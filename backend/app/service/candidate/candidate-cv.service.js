const fs = require('node:fs/promises')
const path = require('node:path')

const { env } = require('../../config')
const { db } = require('../../db')
const { cvAnalysisService } = require('../ai/cv-analysis.service')
const { isVietnameseCvImprovement } = require('../ai/cv-improvement-schema.service')
const { isVietnameseCvQuality } = require('../ai/cv-quality-schema.service')
const { ApiError } = require('../../util')
const { extractCvDocument, extractCvProfile } = require('./cv-extraction.service')
const { toImprovementSuggestion } = require('./cv-improvement-suggestion.service')
const { toQualityAssessment } = require('./cv-quality-assessment.service')

const backendRoot = path.resolve(__dirname, '../../..')
const cvRoot = path.resolve(env.upload.rootDirectory, 'cv')
const avatarRoot = path.resolve(env.upload.rootDirectory, 'cv-avatars')

const toCandidateCv = (cv, qualityAssessment = null, improvementSuggestion = null) => ({
  id: Number(cv.id),
  displayName: cv.displayName,
  originalName: cv.originalName,
  mimeType: cv.mimeType,
  sizeBytes: Number(cv.sizeBytes),
  isDefault: Boolean(cv.isDefault),
  candidateName: cv.candidateName,
  candidateEmail: cv.candidateEmail,
  candidatePhone: cv.candidatePhone,
  headline: cv.headline,
  education: Array.isArray(cv.education) ? cv.education : [],
  experience: Array.isArray(cv.experience) ? cv.experience : [],
  skills: Array.isArray(cv.skills) ? cv.skills : [],
  certificates: Array.isArray(cv.certificates) ? cv.certificates : [],
  projects: Array.isArray(cv.projects) ? cv.projects : [],
  hasAvatar: Boolean(cv.avatarPath),
  extractionStatus: cv.extractionStatus,
  analysisVersion: Number(cv.analysisVersion || 0),
  analysisError: cv.analysisError,
  analyzedAt: cv.analyzedAt,
  createdAt: cv.createdAt,
  updatedAt: cv.updatedAt,
  qualityAssessment: toQualityAssessment(qualityAssessment),
  improvementSuggestion: toImprovementSuggestion(improvementSuggestion),
})

const resolveStoredPath = (storagePath, allowedRoot = cvRoot) => {
  const absolutePath = path.resolve(backendRoot, storagePath)
  if (
    absolutePath !== allowedRoot &&
    !absolutePath.startsWith(`${allowedRoot}${path.sep}`)
  ) {
    throw new ApiError(500, 'Đường dẫn CV không hợp lệ.', 'INVALID_CV_STORAGE_PATH')
  }
  return absolutePath
}

const findOwnedCv = async (userId, id, options = {}) => {
  const cv = await db.CandidateCv.findOne({ where: { id, userId }, ...options })
  if (!cv) throw new ApiError(404, 'Không tìm thấy CV.', 'CV_NOT_FOUND')
  return cv
}

const pickCurrentByCv = (records, cvs, isValidFn) => {
  const cvById = new Map(cvs.map((cv) => [String(cv.id), cv]))
  const currentByCv = new Map()
  records.forEach((record) => {
    const cvId = String(record.candidateCvId)
    const cv = cvById.get(cvId)
    if (
      cv &&
      Number(record.analysisVersion) === Number(cv.analysisVersion) &&
      isValidFn(record) &&
      !currentByCv.has(cvId)
    ) {
      currentByCv.set(cvId, record)
    }
  })
  return currentByCv
}

const listCandidateCvs = async (userId) => {
  const cvs = await db.CandidateCv.findAll({
    where: { userId },
    order: [
      ['isDefault', 'DESC'],
      ['createdAt', 'DESC'],
    ],
  })
  if (!cvs.length) return []

  const cvIds = cvs.map((cv) => cv.id)
  const [assessments, suggestions] = await Promise.all([
    db.CvQualityAssessment.findAll({
      where: { candidateCvId: cvIds },
      order: [
        ['analysisVersion', 'DESC'],
        ['assessedAt', 'DESC'],
      ],
    }),
    db.CvImprovementSuggestion.findAll({
      where: { candidateCvId: cvIds },
      order: [
        ['analysisVersion', 'DESC'],
        ['generatedAt', 'DESC'],
      ],
    }),
  ])

  const currentQualityByCv = pickCurrentByCv(assessments, cvs, isVietnameseCvQuality)
  const currentSuggestionByCv = pickCurrentByCv(
    suggestions,
    cvs,
    isVietnameseCvImprovement,
  )
  return cvs.map((cv) =>
    toCandidateCv(
      cv,
      currentQualityByCv.get(String(cv.id)),
      currentSuggestionByCv.get(String(cv.id)),
    ),
  )
}

const createCandidateCv = async (userId, file, displayName, cvQueue) => {
  if (!file) throw new ApiError(400, 'Vui lòng chọn file CV.', 'CV_FILE_REQUIRED')

  const normalizedDisplayName = displayName?.trim() || path.parse(file.originalname).name
  if (normalizedDisplayName.length > 180) {
    await fs.unlink(file.path).catch(() => undefined)
    throw new ApiError(
      400,
      'Tên CV không được vượt quá 180 ký tự.',
      'INVALID_CV_DISPLAY_NAME',
    )
  }

  const storagePath = path.relative(backendRoot, file.path)
  let cv
  try {
    cv = await db.sequelize.transaction(async (transaction) => {
      const existingCount = await db.CandidateCv.count({ where: { userId }, transaction })
      return db.CandidateCv.create(
        {
          userId,
          displayName: normalizedDisplayName,
          originalName: file.originalname,
          storedName: file.filename,
          storagePath,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          isDefault: existingCount === 0,
          extractionStatus: 'pending',
        },
        { transaction },
      )
    })
    await cvQueue.addExtraction(Number(cv.id))
    return toCandidateCv(cv)
  } catch (error) {
    if (cv) await cv.destroy().catch(() => undefined)
    await fs.unlink(file.path).catch(() => undefined)
    throw error
  }
}

const renameCandidateCv = async (userId, id, displayName) => {
  const cv = await findOwnedCv(userId, id)
  await cv.update({ displayName: displayName.trim() })
  return toCandidateCv(cv)
}

const setDefaultCandidateCv = async (userId, id) =>
  db.sequelize.transaction(async (transaction) => {
    const cv = await findOwnedCv(userId, id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })
    await db.CandidateCv.update({ isDefault: false }, { where: { userId }, transaction })
    await cv.update({ isDefault: true }, { transaction })
    return toCandidateCv(cv)
  })

const deleteCandidateCv = async (userId, id) => {
  const deleted = await db.sequelize.transaction(async (transaction) => {
    const cv = await findOwnedCv(userId, id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    })
    const applicationCount = await db.Application.count({
      where: { candidateCvId: cv.id },
      transaction,
    })
    if (applicationCount > 0) {
      throw new ApiError(
        409,
        'CV này đã được dùng để ứng tuyển nên cần giữ lại trong hồ sơ đã nộp. Bạn có thể tải CV mới và đặt làm mặc định.',
        'CV_USED_IN_APPLICATION',
      )
    }
    const result = {
      path: resolveStoredPath(cv.storagePath),
      avatarPath: cv.avatarPath ? resolveStoredPath(cv.avatarPath, avatarRoot) : null,
      wasDefault: cv.isDefault,
    }
    await cv.destroy({ transaction })

    if (result.wasDefault) {
      const replacement = await db.CandidateCv.findOne({
        where: { userId },
        order: [['createdAt', 'DESC']],
        transaction,
        lock: transaction.LOCK.UPDATE,
      })
      if (replacement) await replacement.update({ isDefault: true }, { transaction })
    }
    return result
  })

  await fs.unlink(deleted.path).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (deleted.avatarPath) {
    await fs.unlink(deleted.avatarPath).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
  }
  return { id: Number(id) }
}

const getCandidateCvDownload = async (userId, id) => {
  const cv = await findOwnedCv(userId, id)
  return {
    absolutePath: resolveStoredPath(cv.storagePath),
    downloadName: cv.originalName,
  }
}

const getCandidateCvAvatar = async (userId, id) => {
  const cv = await findOwnedCv(userId, id)
  if (!cv.avatarPath)
    throw new ApiError(404, 'CV không có ảnh đại diện.', 'CV_AVATAR_NOT_FOUND')
  return resolveStoredPath(cv.avatarPath, avatarRoot)
}

const hasSavedCvContent = (cv) =>
  Boolean(
    cv.candidateName ||
      cv.candidateEmail ||
      cv.candidatePhone ||
      cv.headline ||
      [cv.education, cv.experience, cv.skills, cv.certificates, cv.projects].some(
        (items) => Array.isArray(items) && items.length > 0,
      ),
  )

const processCandidateCv = async (id) => {
  const cv = await db.CandidateCv.findByPk(id)
  if (!cv) return { skipped: true }
  await cv.update({ extractionStatus: 'processing' })
  let document
  let extracted
  let analysisError = null
  try {
    const absolutePath = resolveStoredPath(cv.storagePath)
    document = await extractCvDocument(absolutePath, cv.mimeType)
    try {
      extracted = await cvAnalysisService.analyze(document.text)
    } catch (error) {
      if (
        !['CV_AI_ANALYSIS_FAILED', 'AI_NOT_CONFIGURED', 'OLLAMA_UNAVAILABLE'].includes(
          error.code,
        )
      ) {
        throw error
      }

      if (hasSavedCvContent(cv)) {
        if (document.avatarAbsolutePath)
          await fs.unlink(document.avatarAbsolutePath).catch(() => undefined)

        await cv.update({
          extractionStatus: 'partial',
          analysisError: 'AI chưa thể đọc lại CV. Trang đang hiển thị dữ liệu từ lần phân tích trước.',
        })
        return toCandidateCv(cv)
      }

      extracted = extractCvProfile(document.text)
      if (extracted.extractionStatus === 'failed') throw error

      extracted.extractionStatus = 'partial'
      analysisError = 'AI tạm thời không khả dụng. Hệ thống đã đọc thông tin cơ bản từ file CV.'
    }
    if (extracted.extractionStatus === 'failed')
      throw new ApiError(
        422,
        'Không thể đọc đủ nội dung để xác định đây là một CV hợp lệ.',
        'CV_CONTENT_INSUFFICIENT',
      )
  } catch (error) {
    if (document?.avatarAbsolutePath)
      await fs.unlink(document.avatarAbsolutePath).catch(() => undefined)
    await cv.update({
      extractionStatus: 'failed',
      analysisError:
        error instanceof ApiError
          ? error.message.slice(0, 500)
          : 'Không thể đọc file CV đã lưu. Vui lòng thử lại hoặc tải lại file.',
    })
    throw error
  }
  const avatarPath = document.avatarAbsolutePath
    ? path.relative(backendRoot, document.avatarAbsolutePath)
    : null
  const previousAvatarPath = cv.avatarPath
    ? resolveStoredPath(cv.avatarPath, avatarRoot)
    : null

  try {
    await cv.update({
      candidateName: extracted.candidateName,
      candidateEmail: extracted.candidateEmail,
      candidatePhone: extracted.candidatePhone,
      headline: extracted.headline,
      education: extracted.education,
      experience: extracted.experience,
      skills: extracted.skills,
      certificates: extracted.certificates,
      projects: extracted.projects,
      avatarPath,
      extractionStatus: extracted.extractionStatus,
      analysisVersion: Number(cv.analysisVersion || 0) + 1,
      analysisError,
      analyzedAt: new Date(),
    })
  } catch (error) {
    if (document.avatarAbsolutePath)
      await fs.unlink(document.avatarAbsolutePath).catch(() => undefined)
    throw error
  }

  if (previousAvatarPath && previousAvatarPath !== document.avatarAbsolutePath) {
    await fs.unlink(previousAvatarPath).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
  }
  return toCandidateCv(cv)
}

const queueCandidateCvExtraction = async (userId, id, cvQueue) => {
  const cv = await findOwnedCv(userId, id)
  const previousStatus = cv.extractionStatus
  const previousError = cv.analysisError
  await cv.update({ extractionStatus: 'pending', analysisError: null })
  try {
    await cvQueue.addExtraction(Number(cv.id))
  } catch (error) {
    await db.CandidateCv.update(
      { extractionStatus: previousStatus, analysisError: previousError },
      { where: { id: cv.id, extractionStatus: 'pending' } },
    )
    throw error
  }
  return toCandidateCv(cv)
}

module.exports = {
  createCandidateCv,
  deleteCandidateCv,
  getCandidateCvDownload,
  getCandidateCvAvatar,
  listCandidateCvs,
  processCandidateCv,
  queueCandidateCvExtraction,
  renameCandidateCv,
  setDefaultCandidateCv,
}
