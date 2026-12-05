const { db } = require('../../db')
const { ApiError } = require('../../util')
const { calculateMatchScore, compareCvWithJob } = require('../ai/recruitment-ai.service')

const COMPARISON_VERSION = 3

const serialize = (row) =>
  row
    ? {
        id: Number(row.id),
        cvId: Number(row.candidateCvId),
        jobId: Number(row.jobId),
        jdAnalysisId: Number(row.jobJdAnalysisId),
        cvAnalysisVersion: row.cvAnalysisVersion,
        status: row.status,
        metCriteria: row.metCriteria || [],
        partialCriteria: row.partialCriteria || [],
        missingCriteria: row.missingCriteria || [],
        explanation: row.explanation,
        errorMessage: row.errorMessage,
        comparedAt: row.comparedAt,
        matchScore:
          row.status === 'COMPLETED' && row.scoredAt
            ? row.matchScore !== null && row.matchScore !== undefined
              ? Number(row.matchScore)
              : calculateMatchScore(row)
            : null,
        scoredAt: row.scoredAt || null,
        job: row.job
          ? {
              id: Number(row.job.id),
              title: row.job.title,
              company: row.job.company,
              location: row.job.location,
            }
          : undefined,
        cv: row.cv
          ? {
              id: Number(row.cv.id),
              displayName: row.cv.displayName,
              headline: row.cv.headline,
            }
          : undefined,
      }
    : null
const compactList = (value) =>
  Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : []
const cvData = (cv) => ({
  headline: String(cv.headline || '').slice(0, 220),
  education: compactList(cv.education),
  experience: compactList(cv.experience),
  skills: compactList(cv.skills),
  certificates: compactList(cv.certificates),
  projects: compactList(cv.projects),
})
const jdData = (jd) => ({
  title: jd.title,
  summary: jd.summary,
  responsibilities: jd.responsibilities || [],
  requiredSkills: jd.requiredSkills || [],
  preferredSkills: jd.preferredSkills || [],
  experienceRequirements: jd.experienceRequirements || [],
  educationRequirements: jd.educationRequirements || [],
  keywords: jd.keywords || [],
  mandatoryRequirements: jd.mandatoryRequirements || [],
})

const requestCvJobComparison = async (
  userId,
  { cvId, jobId, force = false },
  aiQueue,
) => {
  const cv = await db.CandidateCv.findOne({ where: { id: cvId, userId } })
  if (!cv)
    throw new ApiError(
      404,
      'Không tìm thấy CV thuộc tài khoản.',
      'CANDIDATE_CV_NOT_FOUND',
    )
  if (!['completed', 'partial'].includes(cv.extractionStatus))
    throw new ApiError(
      409,
      'CV cần được phân tích trước khi so sánh.',
      'CV_ANALYSIS_REQUIRED',
    )
  const job = await db.Job.findOne({
    where: { id: jobId, status: 'ACTIVE', isPublic: true, isHidden: false },
  })
  if (!job)
    throw new ApiError(404, 'Tin tuyển dụng không còn khả dụng.', 'JOB_NOT_AVAILABLE')
  const jd = await db.JobJdAnalysis.findOne({
    where: { jobId, status: 'COMPLETED' },
    order: [['analysisVersion', 'DESC']],
  })
  if (!jd)
    throw new ApiError(
      409,
      'JD chưa được AI phân tích. Nhà tuyển dụng cần phân tích JD trước.',
      'JD_ANALYSIS_REQUIRED',
    )
  let row = await db.CvJobComparison.findOne({
    where: {
      candidateCvId: cv.id,
      jobJdAnalysisId: jd.id,
      cvAnalysisVersion: cv.analysisVersion,
    },
  })
  if (row && !force && row.status === 'PENDING') {
    await aiQueue.addCvJobComparison({ comparisonId: row.id })
    return serialize(row)
  }
  if (row && !force && row.status === 'PROCESSING') {
    const staleAt = Date.now() - 4 * 60 * 1000
    if (new Date(row.updatedAt).getTime() >= staleAt) return serialize(row)
    await row.update({
      status: 'FAILED',
      errorMessage: 'Phiên đối chiếu trước đã quá thời gian xử lý. Vui lòng thử lại.',
    })
  }
  if (
    row &&
    !force &&
    row.status === 'COMPLETED' &&
    row.comparisonVersion === COMPARISON_VERSION
  )
    return serialize(row)
  if (row)
    await row.update({
      status: 'PENDING',
      errorMessage: null,
      metCriteria: null,
      partialCriteria: null,
      missingCriteria: null,
      explanation: null,
      matchScore: null,
      scoredAt: null,
    })
  else
    row = await db.CvJobComparison.create({
      candidateCvId: cv.id,
      jobId: job.id,
      jobJdAnalysisId: jd.id,
      cvAnalysisVersion: cv.analysisVersion,
      status: 'PENDING',
    })
  try {
    await aiQueue.addCvJobComparison({ comparisonId: row.id })
  } catch (error) {
    await row.update({
      status: 'FAILED',
      errorMessage: 'Không thể kết nối hàng đợi AI. Vui lòng kiểm tra Redis và thử lại.',
    })
    throw error
  }
  return serialize(row)
}

const processCvJobComparison = async ({ comparisonId }) => {
  const row = await db.CvJobComparison.findByPk(comparisonId, {
    include: [
      { model: db.CandidateCv, as: 'cv' },
      { model: db.JobJdAnalysis, as: 'jdAnalysis' },
    ],
  })
  if (!row) return null
  await row.update({ status: 'PROCESSING', errorMessage: null })
  try {
    const result = await compareCvWithJob({
      cv: cvData(row.cv),
      jd: jdData(row.jdAnalysis),
    })
    await row.update({
      ...result,
      comparisonVersion: COMPARISON_VERSION,
      status: 'COMPLETED',
      comparedAt: new Date(),
      matchScore: null,
      scoredAt: null,
    })
    return serialize(row)
  } catch (error) {
    await row.update({ status: 'FAILED', errorMessage: error.message.slice(0, 500) })
    throw error
  }
}

const getCvJobComparison = async (userId, { cvId, jobId }) => {
  const cv = await db.CandidateCv.findOne({ where: { id: cvId, userId } })
  if (!cv)
    throw new ApiError(
      404,
      'Không tìm thấy CV thuộc tài khoản.',
      'CANDIDATE_CV_NOT_FOUND',
    )
  const row = await db.CvJobComparison.findOne({
    where: { candidateCvId: cv.id, jobId },
    include: [
      { model: db.Job, as: 'job' },
      { model: db.CandidateCv, as: 'cv' },
    ],
    order: [['updatedAt', 'DESC']],
  })
  return serialize(row)
}

const listCvJobComparisons = async (userId) => {
  const rows = await db.CvJobComparison.findAll({
    include: [
      { model: db.CandidateCv, as: 'cv', where: { userId }, required: true },
      { model: db.Job, as: 'job' },
    ],
    order: [['updatedAt', 'DESC']],
    limit: 20,
  })
  return rows.map(serialize)
}

const scoreCvJobComparison = async (userId, comparisonId) => {
  const row = await db.CvJobComparison.findOne({
    where: { id: comparisonId },
    include: [
      { model: db.CandidateCv, as: 'cv', where: { userId }, required: true },
      { model: db.Job, as: 'job' },
    ],
  })
  if (!row)
    throw new ApiError(
      404,
      'Không tìm thấy kết quả đối chiếu thuộc tài khoản.',
      'CV_JOB_COMPARISON_NOT_FOUND',
    )
  if (row.status !== 'COMPLETED')
    throw new ApiError(
      409,
      'Cần hoàn tất so sánh CV với tin tuyển dụng trước khi chấm điểm phù hợp.',
      'CV_JOB_COMPARISON_NOT_COMPLETED',
    )
  const score = calculateMatchScore(row)
  if (score === null)
    throw new ApiError(
      422,
      'Chưa có đủ tiêu chí để chấm điểm phù hợp.',
      'CV_JOB_SCORE_UNAVAILABLE',
    )
  await row.update({
    matchScore: score,
    scoredAt: new Date(),
  })
  return serialize(row)
}

const deleteCvJobComparison = async (userId, comparisonId) => {
  const row = await db.CvJobComparison.findOne({
    where: { id: comparisonId },
    include: [{ model: db.CandidateCv, as: 'cv', where: { userId }, required: true }],
  })
  if (!row)
    throw new ApiError(
      404,
      'Không tìm thấy kết quả đối chiếu thuộc tài khoản.',
      'CV_JOB_COMPARISON_NOT_FOUND',
    )
  await row.destroy()
  return { id: Number(comparisonId) }
}

const verifyEmployerComparisonAccess = async (userId, { cvId, jobId }) => {
  const profile = await db.EmployerProfile.findOne({ where: { userId } })
  if (!profile)
    throw new ApiError(
      404,
      'Không tìm thấy hồ sơ doanh nghiệp.',
      'EMPLOYER_PROFILE_NOT_FOUND',
    )

  const job = await db.Job.findOne({
    where: { id: jobId, employerProfileId: profile.id },
  })
  if (!job)
    throw new ApiError(
      404,
      'Không tìm thấy tin tuyển dụng thuộc doanh nghiệp.',
      'EMPLOYER_JOB_NOT_FOUND',
    )

  const application = await db.Application.findOne({
    where: { candidateCvId: cvId },
    include: [
      {
        model: db.Job,
        as: 'job',
        where: { employerProfileId: profile.id },
        required: true,
        attributes: ['id', 'title', 'employerProfileId'],
      },
      { model: db.CandidateCv, as: 'cv', required: true },
    ],
    order: [
      ['appliedAt', 'DESC'],
      ['id', 'DESC'],
    ],
  })
  if (!application || !application.cv) {
    throw new ApiError(
      404,
      'Không tìm thấy CV ứng viên trong phạm vi hồ sơ ứng tuyển của doanh nghiệp.',
      'EMPLOYER_CANDIDATE_CV_NOT_FOUND',
    )
  }

  return { profile, job, cv: application.cv }
}

const requestEmployerCvJobComparison = async (
  userId,
  { cvId, jobId, force = false },
  aiQueue,
) => {
  const { job, cv } = await verifyEmployerComparisonAccess(userId, { cvId, jobId })
  if (!['completed', 'partial'].includes(cv.extractionStatus)) {
    throw new ApiError(
      409,
      'CV ứng viên cần được phân tích trước khi đối chiếu.',
      'CV_ANALYSIS_REQUIRED',
    )
  }
  const jd = await db.JobJdAnalysis.findOne({
    where: { jobId: job.id, status: 'COMPLETED' },
    order: [['analysisVersion', 'DESC']],
  })
  if (!jd) {
    throw new ApiError(
      409,
      'Tin tuyển dụng chưa được AI phân tích JD. Vui lòng phân tích JD trước khi đối chiếu CV.',
      'JD_ANALYSIS_REQUIRED',
    )
  }

  let row = await db.CvJobComparison.findOne({
    where: {
      candidateCvId: cv.id,
      jobJdAnalysisId: jd.id,
      cvAnalysisVersion: cv.analysisVersion,
    },
  })
  if (row && !force && row.status === 'PENDING') {
    await aiQueue.addCvJobComparison({ comparisonId: row.id })
    return serialize(row)
  }
  if (row && !force && row.status === 'PROCESSING') {
    const staleAt = Date.now() - 4 * 60 * 1000
    if (new Date(row.updatedAt).getTime() >= staleAt) return serialize(row)
    await row.update({
      status: 'FAILED',
      errorMessage: 'Phiên đối chiếu trước đã quá thời gian xử lý. Vui lòng thử lại.',
    })
  }
  if (
    row &&
    !force &&
    row.status === 'COMPLETED' &&
    row.comparisonVersion === COMPARISON_VERSION
  )
    return serialize(row)
  if (row) {
    await row.update({
      status: 'PENDING',
      errorMessage: null,
      metCriteria: null,
      partialCriteria: null,
      missingCriteria: null,
      explanation: null,
      matchScore: null,
      scoredAt: null,
    })
  } else {
    row = await db.CvJobComparison.create({
      candidateCvId: cv.id,
      jobId: job.id,
      jobJdAnalysisId: jd.id,
      cvAnalysisVersion: cv.analysisVersion,
      status: 'PENDING',
    })
  }
  try {
    await aiQueue.addCvJobComparison({ comparisonId: row.id })
  } catch (error) {
    await row.update({
      status: 'FAILED',
      errorMessage: 'Không thể kết nối hàng đợi AI. Vui lòng kiểm tra Redis và thử lại.',
    })
    throw error
  }
  return serialize(row)
}

const getEmployerCvJobComparison = async (userId, { cvId, jobId }) => {
  const { job, cv } = await verifyEmployerComparisonAccess(userId, { cvId, jobId })
  const row = await db.CvJobComparison.findOne({
    where: { candidateCvId: cv.id, jobId: job.id },
    include: [
      { model: db.Job, as: 'job' },
      { model: db.CandidateCv, as: 'cv' },
    ],
    order: [['updatedAt', 'DESC']],
  })
  return serialize(row)
}

module.exports = {
  deleteCvJobComparison,
  getCvJobComparison,
  getEmployerCvJobComparison,
  listCvJobComparisons,
  processCvJobComparison,
  requestCvJobComparison,
  requestEmployerCvJobComparison,
  scoreCvJobComparison,
}
