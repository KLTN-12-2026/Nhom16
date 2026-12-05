const { expect } = require('chai')
const { buildCvEvidenceSources } = require('../../../app/service/ai/cv-job-context')

const {
  assertMeaningfulJobSource,
  buildJdCriteria,
  calculateMatchScore,
  compactCvForComparison,
  compareCvWithJob,
  normalizeComparisonResult,
  parseModelJson,
} = require('../../../app/service/ai/recruitment-ai.service')

describe('Recruitment AI grounding and JD quality gates', () => {
  it('separates a mixed skill line while retaining its original context', () => {
    const line = 'Thành thạo : MySQL , JavaScript, Node.js, Express; xây dựng REST API'
    const sources = buildCvEvidenceSources({ skills: [line] })
    expect(sources.map((source) => source.text)).to.deep.equal([
      'Thành thạo : MySQL',
      'JavaScript',
      'Node.js',
      'Express',
      'xây dựng REST API',
    ])
    expect(sources.every((source) => source.context === line)).to.equal(true)
    const criteria = [{ id: 'criterion-1', text: 'Thành thạo cơ sở dữ liệu' }]
    const result = normalizeComparisonResult(
      {
        classifications: [
          {
            criterionId: 'criterion-1',
            status: 'met',
            evidenceIds: [sources[0].id],
          },
        ],
      },
      criteria,
      { skills: [line] },
    )
    expect(result.metCriteria[0].evidence).to.equal('Thành thạo : MySQL')
    expect(result.metCriteria[0].evidence).not.to.include('JavaScript')
  })

  it('retains negation when splitting skills from the same line', () => {
    const sources = buildCvEvidenceSources({ skills: ['Chưa biết MySQL, PostgreSQL'] })
    expect(sources[1].text).to.equal('PostgreSQL')
    expect(sources[1].context).to.equal('Chưa biết MySQL, PostgreSQL')
  })
  const validJd = {
    responsibilities: ['Phát triển API REST bằng Node.js'],
    requiredSkills: ['Node.js', 'MySQL'],
    preferredSkills: ['Redis'],
    experienceRequirements: ['Tối thiểu 1 năm kinh nghiệm backend'],
    educationRequirements: ['Tốt nghiệp Công nghệ thông tin'],
    mandatoryRequirements: ['Có kinh nghiệm xây dựng REST API'],
  }

  it('sends proficiency and generic database requirements with full CV context to the AI', async () => {
    const cv = {
      skills: ['Thành thạo MySQL'],
      experience: ['Chưa từng sử dụng PostgreSQL'],
    }
    const result = await compareCvWithJob(
      {
        cv,
        jd: { requiredSkills: ['Thành thạo database', 'PostgreSQL'] },
      },
      async (schema, prompt, data) => {
        expect(prompt).to.include('MySQL là một hệ quản trị database')
        expect(prompt).to.include('Chiều ngược lại')
        expect(
          data.cv
            .filter((source) => source.section === 'skills')
            .map((source) => source.text),
        ).to.deep.equal(cv.skills)
        expect(
          data.cv
            .filter((source) => source.section === 'experience')
            .map((source) => source.text),
        ).to.deep.equal(cv.experience)
        expect(data.criteria).to.have.length(2)
        expect(
          schema.properties.classifications.items.properties.evidenceIds.items.enum,
        ).to.deep.equal(data.cv.map((source) => source.id))
        return {
          classifications: [
            {
              criterionId: 'criterion-1',
              status: 'met',
              evidenceIds: [data.cv.find((source) => source.section === 'skills').id],
            },
            { criterionId: 'criterion-2', status: 'missing', evidenceIds: [] },
          ],
          explanation: 'MySQL đáp ứng yêu cầu database chung.',
        }
      },
    )
    expect(result.metCriteria[0].criterion).to.equal('Thành thạo database')
    expect(result.missingCriteria[0].criterion).to.equal('PostgreSQL')
  })

  it('preserves context beyond the first four experience items', async () => {
    const experience = Array.from({ length: 8 }, (_, i) => 'Dự án ' + i)
    experience.push('Thiết kế database MySQL cho hệ thống tuyển dụng')
    await compareCvWithJob(
      { cv: { experience }, jd: validJd },
      async (schema, prompt, data) => {
        expect(
          data.cv
            .filter((source) => source.section === 'experience')
            .map((source) => source.text),
        ).to.deep.equal(experience)
        return {
          classifications: [
            { criterionId: data.criteria[0].id, status: 'missing', evidence: '' },
          ],
        }
      },
    )
  })

  it('rejects the garbage JD that previously produced a 77% match', () => {
    expect(() =>
      assertMeaningfulJobSource({
        title: 'front end',
        description: 'adasdadadasdasdasdasdasdsadasd',
        requirements: ['ádsada'],
        benefits: ['ádasadsa'],
        skills: ['react'],
      }),
    )
      .to.throw()
      .with.property('code', 'JD_SOURCE_INVALID')
  })

  it('builds one unique canonical criterion list from the JD', () => {
    const criteria = buildJdCriteria({
      ...validJd,
      requiredSkills: ['Node.js', ' node.js ', 'MySQL'],
      mandatoryRequirements: ['Node.js'],
    })
    expect(criteria.map((item) => item.text)).to.deep.equal([
      'Node.js',
      'MySQL',
      'Tối thiểu 1 năm kinh nghiệm backend',
      'Tốt nghiệp Công nghệ thông tin',
      'Phát triển API REST bằng Node.js',
      'Redis',
    ])
    expect(new Set(criteria.map((item) => item.id)).size).to.equal(criteria.length)
  })

  it('limits comparison to the 8 most important unique JD criteria', () => {
    const criteria = buildJdCriteria({
      mandatoryRequirements: Array.from(
        { length: 20 },
        (_, index) => `Tiêu chí bắt buộc số ${index + 1}`,
      ),
    })
    expect(criteria).to.have.length(8)
    expect(criteria[7].text).to.equal('Tiêu chí bắt buộc số 8')
  })

  it('rejects invented criterion ids from the model', () => {
    const criteria = buildJdCriteria(validJd)
    expect(() =>
      normalizeComparisonResult(
        {
          metCriteria: [
            { criterionId: 'invented-criterion', evidence: 'Không có trong JD.' },
          ],
          partialCriteria: [],
          missingCriteria: [],
          explanation: 'Kết quả đối chiếu.',
        },
        criteria,
      ),
    )
      .to.throw()
      .with.property('code', 'CV_JOB_COMPARISON_UNGROUNDED')
  })

  it('rejects a criterion classified into more than one group', () => {
    const criteria = buildJdCriteria(validJd)
    const criterionId = criteria[0].id
    expect(() =>
      normalizeComparisonResult(
        {
          metCriteria: [{ criterionId, evidence: 'Bằng chứng A.' }],
          partialCriteria: [{ criterionId, evidence: 'Bằng chứng B.' }],
          missingCriteria: [],
          explanation: 'Kết quả đối chiếu.',
        },
        criteria,
      ),
    )
      .to.throw()
      .with.property('code', 'CV_JOB_COMPARISON_UNGROUNDED')
  })

  it('fills omitted criteria as missing and preserves canonical JD text', () => {
    const criteria = buildJdCriteria(validJd)
    const result = normalizeComparisonResult(
      {
        metCriteria: [
          { criterionId: criteria[0].id, evidence: 'CV ghi rõ kinh nghiệm REST API.' },
        ],
        partialCriteria: [],
        missingCriteria: [],
        explanation: 'Chỉ đối chiếu trên dữ liệu có trong CV.',
      },
      criteria,
    )
    expect(result.metCriteria[0].criterion).to.equal(criteria[0].text)
    expect(result.missingCriteria).to.have.length(criteria.length - 1)
    expect(
      result.metCriteria.length +
        result.partialCriteria.length +
        result.missingCriteria.length,
    ).to.equal(criteria.length)
  })

  it('adds a safe explanation when a small local model omits only that field', () => {
    const criteria = buildJdCriteria(validJd)
    const result = normalizeComparisonResult(
      {
        classifications: [
          {
            criterionId: criteria[0].id,
            status: 'met',
            evidence: 'CV có kinh nghiệm REST API.',
          },
        ],
      },
      criteria,
    )
    expect(result.explanation).to.include('tiêu chí JD')
    expect(result.metCriteria).to.have.length(1)
  })

  it('rejects unknown classification statuses from JSON mode', () => {
    const criteria = buildJdCriteria(validJd)
    expect(() =>
      normalizeComparisonResult(
        {
          classifications: [
            { criterionId: criteria[0].id, status: 'maybe', evidence: 'Không rõ.' },
          ],
        },
        criteria,
      ),
    )
      .to.throw()
      .with.property('code', 'CV_JOB_COMPARISON_UNGROUNDED')
  })

  it('normalizes compact aliases returned by a small local model', () => {
    const criteria = buildJdCriteria(validJd)
    const result = normalizeComparisonResult(
      { criteria: [{ id: criteria[0].id, status: 'met', message: 'CV có REST API.' }] },
      criteria,
    )
    expect(result.metCriteria[0].criterion).to.equal(criteria[0].text)
    expect(result.explanation).to.include('tiêu chí JD')
  })

  it('preserves contextual missing judgments despite matching skill names', () => {
    const criteria = buildJdCriteria({
      requiredSkills: ['Thành thạo database'],
      experienceRequirements: ['3 năm Node.js'],
    })
    const result = normalizeComparisonResult(
      {
        classifications: criteria.map((item) => ({
          criterionId: item.id,
          status: 'missing',
          evidence: '',
        })),
      },
      criteria,
      { skills: ['Chưa biết database', 'Node.js'] },
    )
    expect(result.metCriteria).to.have.length(0)
    expect(result.missingCriteria).to.have.length(2)
  })

  it('preserves partial proficiency instead of promoting a technology mention', () => {
    const criteria = buildJdCriteria({
      requiredSkills: ['Thành thạo database', 'Docker'],
    })
    const result = normalizeComparisonResult(
      {
        classifications: [
          {
            criterionId: criteria[0].id,
            status: 'partial',
            evidence: 'MySQL',
          },
        ],
      },
      criteria,
      { skills: ['MySQL'] },
    )
    expect(result.partialCriteria).to.have.length(1)
    expect(result.metCriteria).to.have.length(0)
  })

  it('rejects invented evidence even when the criterion exists', () => {
    const criteria = buildJdCriteria(validJd)
    expect(() =>
      normalizeComparisonResult(
        {
          classifications: [
            {
              criterionId: criteria[0].id,
              status: 'met',
              evidence: '5 năm Backend tại Google',
            },
          ],
        },
        criteria,
        { skills: ['Node.js'] },
      ),
    )
      .to.throw()
      .with.property('code', 'CV_JOB_COMPARISON_UNGROUNDED')
  })

  it('resolves multiple source IDs into original CV text without generated quotations', () => {
    const criteria = buildJdCriteria(validJd)
    const cv = {
      skills: ['Thành thạo MySQL: thiết kế bảng và truy vấn'],
      projects: ['Built RESTful APIs using Node.js.'],
    }
    const result = normalizeComparisonResult(
      {
        classifications: [
          {
            criterionId: criteria[0].id,
            status: 'met',
            evidenceIds: ['cv-1', 'cv-2'],
          },
        ],
      },
      criteria,
      cv,
    )
    expect(result.metCriteria[0].evidence).to.equal(
      cv.skills[0] + '\n\n' + cv.projects[0],
    )
  })

  for (const ids of [[], ['invented-id'], ['cv-1', 'cv-1']]) {
    it(`rejects invalid source references ${JSON.stringify(ids)}`, () => {
      const criteria = buildJdCriteria(validJd)
      expect(() =>
        normalizeComparisonResult(
          {
            classifications: [
              {
                criterionId: criteria[0].id,
                status: 'met',
                evidenceIds: ids,
              },
            ],
          },
          criteria,
          { skills: ['MySQL'] },
        ),
      )
        .to.throw()
        .with.property('code', 'CV_JOB_COMPARISON_UNGROUNDED')
    })
  }

  it('preserves a negative source and the AI missing judgment', () => {
    const criteria = buildJdCriteria(validJd)
    const result = normalizeComparisonResult(
      {
        classifications: [
          {
            criterionId: criteria[0].id,
            status: 'missing',
            evidenceIds: [],
          },
        ],
      },
      criteria,
      { skills: ['Chưa từng sử dụng MySQL'] },
    )
    expect(result.metCriteria).to.have.length(0)
    expect(result.missingCriteria).to.have.length(criteria.length)
  })

  it('rejects missing results that cite a positive evidence source', () => {
    const criteria = buildJdCriteria(validJd)
    expect(() =>
      normalizeComparisonResult(
        {
          classifications: [
            {
              criterionId: criteria[0].id,
              status: 'missing',
              evidenceIds: ['cv-1'],
            },
          ],
        },
        criteria,
        { skills: ['MySQL'] },
      ),
    )
      .to.throw()
      .with.property('code', 'CV_JOB_COMPARISON_UNGROUNDED')
  })

  it('rejects a CV with no extracted content before calling the model', async () => {
    let called = false
    try {
      await compareCvWithJob({ cv: {}, jd: validJd }, async () => {
        called = true
      })
      expect.fail('Expected an empty CV error')
    } catch (error) {
      expect(error.code).to.equal('CV_COMPARISON_SOURCE_EMPTY')
    }
    expect(called).to.equal(false)
  })

  it('keeps relevant late CV evidence while removing unrelated content before AI inference', () => {
    const criteria = buildJdCriteria({
      mandatoryRequirements: [
        'Có kinh nghiệm Node.js và Redis',
        'Có kinh nghiệm triển khai sản phẩm thực tế',
      ],
    })
    const compact = compactCvForComparison(
      {
        experience: Array.from(
          { length: 20 },
          (_, index) => `Nội dung không liên quan số ${index + 1}`,
        ).concat('Xây dựng NodeJS API và cache bằng Redis'),
        projects: Array.from(
          { length: 20 },
          (_, index) => `Dự án thiết kế số ${index + 1}`,
        ),
        skills: ['HTML', 'CSS', 'NodeJS', 'Redis'],
      },
      criteria,
    )
    expect(compact.experience.join(' ')).to.include('NodeJS API')
    expect(compact.experience.length).to.be.at.most(4)
    expect(compact.projects.length).to.be.at.most(4)
  })

  it('calculates the match score deterministically from grounded groups', () => {
    expect(
      calculateMatchScore({
        metCriteria: [{}, {}],
        partialCriteria: [{}, {}, {}, {}],
        missingCriteria: [{}, {}],
      }),
    ).to.equal(50)
    expect(calculateMatchScore()).to.equal(null)
  })

  it('parses structured JSON wrapped by a small local model with extra text', () => {
    expect(
      parseModelJson('Kết quả:\n```json\n{"title":"Backend Developer"}\n```'),
    ).to.deep.equal({ title: 'Backend Developer' })
  })

  it('rejects a truncated structured response with a stable error code', () => {
    expect(() => parseModelJson('{"title":"Backend Developer"'))
      .to.throw()
      .with.property('code', 'AI_RESULT_INVALID')
  })
})
