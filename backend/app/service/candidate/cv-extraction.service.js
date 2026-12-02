const crypto = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')

const mammoth = require('mammoth')
const pdfParse = require('pdf-parse')
const sharp = require('sharp')

const { env } = require('../../config')

const avatarDirectory = path.resolve(env.upload.rootDirectory, 'cv-avatars')
const ignoredHeadings =
  /^(curriculum vitae|resume|cv|profile|contact|personal information|thông tin cá nhân|hồ sơ|mục tiêu nghề nghiệp)$/i
const cvSectionPattern =
  /\b(kinh nghiệm|học vấn|kỹ năng|mục tiêu nghề nghiệp|chứng chỉ|dự án|work experience|education|skills|career objective|certifications?|projects?)\b/gi
const sectionDefinitions = Object.freeze({
  education: /^(học vấn|hoc van|education|academic background)$/i,
  experience:
    /^(kinh nghiệm|kinh nghiem|kinh nghiệm làm việc|kinh nghiem lam viec|work experience|experience)$/i,
  skills: /^(kỹ năng|ky nang|skills?|technical skills?|core competencies)$/i,
  certificates:
    /^(chứng chỉ|chung chi|certifications?|certificates?|awards?(?:\s*(?:&|and)\s*certifications?)?)$/i,
  projects: /^(dự án|du an|projects?|personal projects?|academic projects?)$/i,
})
const anySectionHeading =
  /^(kinh nghiem(?: lam viec)?|work experience|experience|hoc van|education|ky nang|skills?|technical skills?|core competencies|muc tieu nghe nghiep|career objective|summary|profile|chung chi|certifications?|certificates?|awards?(?:\s*(?:&|and)\s*certifications?)?|du an|projects?|personal projects?|academic projects?|hoat dong|activities|ngon ngu|languages?|so thich|interests?|nguoi tham chieu|references?)$/i

const normalizeText = (value) =>
  value
    .replace(/\u0000/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()

const normalizeHeading = (value) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[•●▪■►▶◆◇★☆]/g, '')
    .replace(/[:\-–—|]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()

const cleanSectionItem = (value) =>
  value
    .replace(/^[\s•●▪■►▶◆◇★☆✓✔+\-*–—]+/, '')
    .replace(/\s+/g, ' ')
    .trim()

const uniqueItems = (items, limit) =>
  [
    ...new Set(
      items
        .map(cleanSectionItem)
        .filter((item) => item.length >= 2 && item.length <= 260),
    ),
  ].slice(0, limit)

const getSectionName = (line) => {
  const heading = normalizeHeading(line)
  return (
    Object.entries(sectionDefinitions).find(([, pattern]) =>
      pattern.test(heading),
    )?.[0] || null
  )
}

const extractCareerSections = (text) => {
  const lines = normalizeText(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const sections = {
    education: [],
    experience: [],
    skills: [],
    certificates: [],
    projects: [],
  }
  let currentSection = null

  for (const line of lines) {
    const [possibleHeading, ...inlineParts] = line.split(':')
    const sectionName = getSectionName(possibleHeading)
    if (sectionName) {
      currentSection = sectionName
      const inlineValue = inlineParts.join(':').trim()
      if (inlineValue) sections[currentSection].push(inlineValue)
      continue
    }

    if (anySectionHeading.test(normalizeHeading(line))) {
      currentSection = null
      continue
    }

    if (currentSection) sections[currentSection].push(line)
  }

  const skillItems = sections.skills.flatMap((line) => line.split(/[,;|·•●▪]+/))
  return {
    education: uniqueItems(sections.education, 12),
    experience: uniqueItems(sections.experience, 16),
    skills: uniqueItems(skillItems, 16),
    certificates: uniqueItems(sections.certificates, 8),
    projects: uniqueItems(sections.projects, 10),
  }
}

const extractBasicInformation = (text) => {
  const normalized = normalizeText(text)
  const lines = normalized
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const candidateEmail =
    normalized.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]?.toLowerCase() || null
  const rawPhone = normalized.match(/(?:\+?84|0)(?:[ .-]?\d){9,10}/)?.[0] || null
  const candidatePhone = rawPhone?.replace(/[ .-]/g, '') || null
  const sectionMatches = normalized.match(cvSectionPattern) || []
  const isLikelyCv = Boolean(
    candidateEmail ||
      candidatePhone ||
      new Set(sectionMatches.map((value) => value.toLowerCase())).size >= 2,
  )

  if (!isLikelyCv) {
    return {
      candidateName: null,
      candidateEmail: null,
      candidatePhone: null,
      headline: null,
      isLikelyCv: false,
    }
  }

  const nameIndex = lines.findIndex((line) => {
    const words = line.split(/\s+/)
    return (
      line.length <= 80 &&
      words.length >= 2 &&
      words.length <= 7 &&
      !ignoredHeadings.test(line) &&
      !line.includes('@') &&
      !/\d{4,}/.test(line)
    )
  })
  const candidateName = nameIndex >= 0 ? lines[nameIndex].slice(0, 180) : null
  const headline =
    lines
      .slice(Math.max(nameIndex + 1, 0))
      .find(
        (line) =>
          line.length <= 120 &&
          line !== candidateEmail &&
          !line.includes('@') &&
          !/(?:\+?84|0)(?:[ .-]?\d){9,10}/.test(line) &&
          !ignoredHeadings.test(line),
      )
      ?.slice(0, 255) || null

  return { candidateName, candidateEmail, candidatePhone, headline, isLikelyCv: true }
}

const saveBestAvatar = async (images) => {
  const candidates = (
    await Promise.all(
      images.map(async ({ buffer, contentType }) => {
        if (!/^image\/(png|jpe?g|webp)$/i.test(contentType)) return null
        const metadata = await sharp(buffer)
          .metadata()
          .catch(() => null)
        if (
          !metadata?.width ||
          !metadata?.height ||
          metadata.width < 100 ||
          metadata.height < 100
        )
          return null
        const ratio =
          Math.max(metadata.width, metadata.height) /
          Math.min(metadata.width, metadata.height)
        if (ratio > 2.2) return null
        return { buffer, score: (metadata.width * metadata.height) / ratio }
      }),
    )
  )
    .filter(Boolean)
    .sort((left, right) => right.score - left.score)

  if (!candidates.length) return null
  await fs.mkdir(avatarDirectory, { recursive: true })
  const filename = `${crypto.randomUUID()}.webp`
  const absolutePath = path.join(avatarDirectory, filename)
  await sharp(candidates[0].buffer)
    .rotate()
    .resize(360, 360, { fit: 'cover', position: 'attention' })
    .webp({ quality: 84 })
    .toFile(absolutePath)
  return absolutePath
}

const extractDocx = async (absolutePath) => {
  const images = []
  const imageConverter = mammoth.images.imgElement(async (image) => {
    images.push({ buffer: await image.readAsBuffer(), contentType: image.contentType })
    return { src: '' }
  })
  const [textResult] = await Promise.all([
    mammoth.extractRawText({ path: absolutePath }),
    mammoth.convertToHtml({ path: absolutePath }, { convertImage: imageConverter }),
  ])
  return { text: textResult.value, avatarAbsolutePath: await saveBestAvatar(images) }
}

const extractPdf = async (absolutePath) => {
  const buffer = await fs.readFile(absolutePath)
  const [result, images] = await Promise.all([pdfParse(buffer), extractPdfImages(buffer)])
  return { text: result.text, avatarAbsolutePath: await saveBestAvatar(images) }
}

const extractPdfImages = async (buffer) => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const document = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableWorker: true,
  }).promise
  const images = []

  try {
    const pageLimit = Math.min(document.numPages, 2)
    for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const operatorList = await page.getOperatorList()
      const imageReferences = []

      operatorList.fnArray.forEach((operator, index) => {
        if (
          operator === pdfjs.OPS.paintImageXObject ||
          operator === pdfjs.OPS.paintInlineImageXObject
        ) {
          imageReferences.push(operatorList.argsArray[index][0])
        }
      })

      for (const reference of [...new Set(imageReferences)]) {
        const image =
          typeof reference === 'string'
            ? await new Promise((resolve) => page.objs.get(reference, resolve))
            : reference
        if (!image?.data || !image.width || !image.height) continue

        const channels =
          image.kind === pdfjs.ImageKind.RGB_24BPP
            ? 3
            : image.kind === pdfjs.ImageKind.RGBA_32BPP
              ? 4
              : 0
        if (!channels) continue

        const pngBuffer = await sharp(Buffer.from(image.data), {
          raw: { width: image.width, height: image.height, channels },
        })
          .png()
          .toBuffer()
        images.push({ buffer: pngBuffer, contentType: 'image/png' })
      }
    }
    return images
  } finally {
    await document.destroy()
  }
}

const extractCvData = async (absolutePath, mimeType) => {
  try {
    const extracted = await extractCvDocument(absolutePath, mimeType)
    const basicInformation = extractBasicInformation(extracted.text)
    const careerSections = extractCareerSections(extracted.text)
    return {
      candidateName: basicInformation.candidateName,
      candidateEmail: basicInformation.candidateEmail,
      candidatePhone: basicInformation.candidatePhone,
      headline: basicInformation.headline,
      ...careerSections,
      avatarAbsolutePath: extracted.avatarAbsolutePath,
      extractionStatus: !basicInformation.isLikelyCv
        ? 'failed'
        : basicInformation.candidateName &&
            (basicInformation.candidateEmail || basicInformation.candidatePhone)
          ? 'completed'
          : 'partial',
    }
  } catch (error) {
    return {
      candidateName: null,
      candidateEmail: null,
      candidatePhone: null,
      headline: null,
      education: [],
      experience: [],
      skills: [],
      certificates: [],
      projects: [],
      avatarAbsolutePath: null,
      extractionStatus: 'failed',
    }
  }
}

const extractCvDocument = (absolutePath, mimeType) =>
  mimeType === 'application/pdf' ? extractPdf(absolutePath) : extractDocx(absolutePath)

module.exports = {
  extractBasicInformation,
  extractCareerSections,
  extractCvData,
  extractCvDocument,
}
