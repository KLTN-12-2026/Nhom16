const { expect } = require('chai')
const { db } = require('../../../app/db')
const ai = require('../../../app/service/ai/recruitment-ai.service')
const { COMPARISON_VERSION } = require('../../../app/service/ai/cv-job-context')

describe('Candidate and employer comparison pipeline parity', () => {
  const path =
    require.resolve('../../../app/service/candidate/cv-job-comparison.service')
  const keys = [
    'EmployerProfile',
    'CandidateCv',
    'Job',
    'JobJdAnalysis',
    'Application',
    'CvJobComparison',
  ]
  let originals, cached, compare, service
  const cv = {
    id: 21,
    userId: 3,
    analysisVersion: 2,
    extractionStatus: 'completed',
    skills: ['Thành thạo MySQL, JS'],
    projects: [
      {
        name: 'API',
        technologies: ['MySQL', 'JS'],
        description: 'Thiết kế CSDL',
      },
    ],
    experience: [{ role: 'Intern', company: 'Demo', duration: '3 tháng' }],
  }
  const jd = {
    id: 71,
    jobId: 10,
    requiredSkills: ['Cơ sở dữ liệu', 'JavaScript'],
  }
  const row = (values) => ({
    ...values,
    async update(next) {
      Object.assign(this, next)
      return this
    },
  })

  beforeEach(() => {
    originals = Object.fromEntries(keys.map((key) => [key, db[key]]))
    cached = require.cache[path]
    compare = ai.compareCvWithJob
    delete require.cache[path]
    db.EmployerProfile = { findOne: async () => ({ id: 5 }) }
    db.CandidateCv = { findOne: async () => cv }
    db.Job = { findOne: async () => ({ id: 10, employerProfileId: 5 }) }
    db.JobJdAnalysis = { findOne: async () => jd }
    db.Application = {
      findOne: async ({ include }) => {
        expect(include[0].where.employerProfileId).to.equal(5)
        expect(include[0].required).to.equal(true)
        return { cv }
      },
    }
  })
  afterEach(() => {
    for (const key of keys) {
      if (originals[key] === undefined) delete db[key]
      else db[key] = originals[key]
    }
    ai.compareCvWithJob = compare
    delete require.cache[path]
    if (cached) require.cache[path] = cached
  })

  it('uses the same version invalidation and queue payload after each role access check', async () => {
    service = require(path)
    const queued = []
    const queue = {
      addCvJobComparison: async (payload) => queued.push(payload),
    }
    db.CvJobComparison = {
      findOne: async () =>
        row({
          id: 99,
          candidateCvId: 21,
          jobId: 10,
          jobJdAnalysisId: 71,
          cvAnalysisVersion: 2,
          status: 'COMPLETED',
          comparisonVersion: COMPARISON_VERSION - 1,
          metCriteria: [{ criterion: 'Old' }],
          matchScore: 100,
          scoredAt: new Date(),
        }),
    }
    const candidate = await service.requestCvJobComparison(
      3,
      { cvId: 21, jobId: 10 },
      queue,
    )
    const employer = await service.requestEmployerCvJobComparison(
      2,
      { cvId: 21, jobId: 10 },
      queue,
    )
    expect(candidate).to.deep.equal(employer)
    expect(employer.status).to.equal('PENDING')
    expect(employer.metCriteria).to.deep.equal([])
    expect(employer.matchScore).to.equal(null)
    expect(queued).to.deep.equal([{ comparisonId: 99 }, { comparisonId: 99 }])
  })

  it('preserves structured experience and project context through the worker to AI', async () => {
    ai.compareCvWithJob = async (payload) => {
      expect(payload.cv.projects).to.deep.equal(cv.projects)
      expect(payload.cv.experience).to.deep.equal(cv.experience)
      expect(JSON.stringify(payload)).not.to.include('[object Object]')
      expect(payload.cv.skills).to.deep.equal(cv.skills)
      return {
        metCriteria: [{ criterion: 'Cơ sở dữ liệu', evidence: 'Thành thạo MySQL' }],
        partialCriteria: [],
        missingCriteria: [],
      }
    }
    service = require(path)
    const record = row({
      id: 99,
      candidateCvId: 21,
      jobId: 10,
      cv,
      jdAnalysis: jd,
    })
    db.CvJobComparison = { findByPk: async () => record }
    const result = await service.processCvJobComparison({ comparisonId: 99 })
    expect(result.status).to.equal('COMPLETED')
    expect(record.comparisonVersion).to.equal(COMPARISON_VERSION)
    expect(result.metCriteria[0].evidence).to.equal('Thành thạo MySQL')
  })

  it('blocks a foreign job before reading or sending candidate data', async () => {
    service = require(path)
    db.Job.findOne = async () => null
    db.Application.findOne = async () => {
      throw new Error('Must not read CV')
    }
    try {
      await service.requestEmployerCvJobComparison(2, { cvId: 21, jobId: 999 }, {})
      throw new Error('Expected denied access')
    } catch (error) {
      expect(error.code).to.equal('EMPLOYER_JOB_NOT_FOUND')
    }
  })
})
