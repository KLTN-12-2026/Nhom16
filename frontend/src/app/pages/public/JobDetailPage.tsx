import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { getPublicJobApi, downloadPublicJobJdApi, type JobData } from '../../apis/job'
import { listCandidateCvsApi, type CandidateCv } from '../../apis/candidate'
import {
  applyToJobApi,
  getCandidateApplicationJobApi,
  submitReportApi,
  toggleFavoriteJobApi,
} from '../../apis/recruitment'
import { ROUTE } from '../../constants/route.constant'
import { ROLE } from '../../constants/role.constant'
import { useAuth } from '../../provider/auth-provider'

export default function JobDetailPage() {
  const { id, applicationId } = useParams<{ id: string; applicationId: string }>()
  const location = useLocation()
  const { user } = useAuth()
  const [job, setJob] = useState<JobData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [applied, setApplied] = useState(false)
  const [showApply, setShowApply] = useState(false)
  const [cvs, setCvs] = useState<CandidateCv[]>([])
  const [actionError, setActionError] = useState('')
  const [saved, setSaved] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [reportType, setReportType] = useState('JOB')
  const [reportContent, setReportContent] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [reportSuccess, setReportSuccess] = useState('')
  const {
    register,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<{ cvId: string; coverLetter: string }>()

  useEffect(() => {
    if (showApply && user?.role === ROLE.CANDIDATE)
      listCandidateCvsApi()
        .then((response) => setCvs(response.data.cvs))
        .catch((cause) => setActionError(cause.message))
  }, [showApply, user?.role])

  useEffect(() => {
    const request = applicationId
      ? getCandidateApplicationJobApi(applicationId)
      : getPublicJobApi(id || '')
    request
      .then((response) => {
        setJob(response.data)
        setLoading(false)
      })
      .catch((err) => {
        setError(err.message)
        setLoading(false)
      })
  }, [applicationId, id])

  const jobsPath = applicationId
    ? '/candidate/applications'
    : location.pathname.startsWith('/candidate/')
      ? ROUTE.CANDIDATE_JOBS
      : ROUTE.JOBS

  if (loading) {
    return (
      <main className="container py-5 text-center">
        <div className="spinner-border text-primary" role="status">
          <span className="visually-hidden">Đang tải...</span>
        </div>
        <p className="mt-3 text-muted">Đang tải thông tin việc làm...</p>
      </main>
    )
  }

  if (error || !job) {
    return (
      <main className="container py-5 text-center">
        <div className="alert alert-warning d-inline-block px-4 py-3">
          <i className="bi bi-exclamation-triangle-fill me-2" />
          {error || 'Tin tuyển dụng không tồn tại.'}
        </div>
        <div className="mt-4">
          <Link to={jobsPath} className="btn btn-outline-primary">
            <i className="bi bi-arrow-left me-2" /> Quay lại danh sách việc làm
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="job-detail-page container py-4">
      <nav aria-label="breadcrumb" className="mb-4">
        <ol className="breadcrumb">
          <li className="breadcrumb-item">
            <Link to={ROUTE.HOME}>Trang chủ</Link>
          </li>
          <li className="breadcrumb-item">
            <Link to={jobsPath}>Việc làm</Link>
          </li>
          <li className="breadcrumb-item active" aria-current="page">
            {job.title}
          </li>
        </ol>
      </nav>

      <div className="row g-4">
        <div className="col-lg-8">
          <div className="card border-0 shadow-sm p-4 mb-4 rounded-4">
            <div className="d-flex align-items-start gap-3">
              <div className="rounded-3 bg-primary text-white d-flex align-items-center justify-content-center fw-bold fs-4 job-detail-logo-box">
                {job.companyLogo || 'NT'}
              </div>
              <div className="flex-grow-1">
                <span className="badge bg-success-subtle text-success px-3 py-1 rounded-pill mb-2">
                  Đang tuyển dụng
                </span>
                <h1 className="h3 fw-bold mb-1">{job.title}</h1>
                <p className="text-secondary fw-semibold mb-0">{job.company}</p>
              </div>
            </div>

            <hr className="my-3 text-muted" />

            <div className="row g-3 py-2">
              <div className="col-sm-6 col-md-3">
                <small className="text-muted d-block">Mức lương</small>
                <strong className="text-primary fs-6">{job.salary}</strong>
              </div>
              <div className="col-sm-6 col-md-3">
                <small className="text-muted d-block">Địa điểm</small>
                <strong>{job.location}</strong>
              </div>
              <div className="col-sm-6 col-md-3">
                <small className="text-muted d-block">Hình thức</small>
                <strong>{job.workModeLabel}</strong>
              </div>
              <div className="col-sm-6 col-md-3">
                <small className="text-muted d-block">Hạn nộp hồ sơ</small>
                <strong className="text-danger">{job.deadline}</strong>
              </div>
            </div>

            <div className="d-flex flex-wrap gap-2 mt-3">
              {job.tags.map((tag) => (
                <span key={tag} className="badge bg-light text-dark border px-2 py-1">
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          <div className="card border-0 shadow-sm p-4 mb-4 rounded-4">
            <h2 className="h5 fw-bold text-dark border-bottom pb-2 mb-3">
              Mô tả công việc
            </h2>
            <p className="text-secondary lh-lg">{job.description}</p>

            <h2 className="h5 fw-bold text-dark border-bottom pb-2 mb-3 mt-4">
              Yêu cầu ứng viên
            </h2>
            <ul className="text-secondary lh-lg ps-3">
              {job.requirements.map((req, idx) => (
                <li key={idx} className="mb-1">
                  {req}
                </li>
              ))}
            </ul>

            <h2 className="h5 fw-bold text-dark border-bottom pb-2 mb-3 mt-4">
              Quyền lợi & Chế độ
            </h2>
            <ul className="text-secondary lh-lg ps-3">
              {job.benefits.map((ben, idx) => (
                <li key={idx} className="mb-1">
                  {ben}
                </li>
              ))}
            </ul>

            {job.jdFiles && job.jdFiles.length > 0 && (
              <>
                <h2 className="h5 fw-bold text-dark border-bottom pb-2 mb-3 mt-4">
                  Tài liệu mô tả công việc (JD đính kèm)
                </h2>
                <div className="d-flex flex-column gap-2">
                  {job.jdFiles.map((file) => (
                    <div
                      className="d-flex align-items-center justify-content-between p-3 bg-light rounded-3 border"
                      key={file.id}
                    >
                      <div className="d-flex align-items-center gap-3">
                        <i
                          className={`fs-3 bi ${file.originalName.endsWith('.docx') ? 'bi-file-earmark-word text-primary' : 'bi-file-earmark-pdf text-danger'}`}
                        />
                        <div>
                          <strong className="d-block text-dark">
                            {file.originalName}
                          </strong>
                          <small className="text-muted">
                            {Math.round(file.sizeBytes / 1024)} KB
                          </small>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary fw-semibold px-3 py-1 rounded-pill"
                        onClick={() =>
                          void downloadPublicJobJdApi(job.id, file.id, file.originalName)
                        }
                      >
                        <i className="bi bi-download me-1" /> Tải về
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="col-lg-4">
          <div className="card border-0 shadow-sm p-4 rounded-4 position-sticky job-detail-sticky-card">
            <h3 className="h6 fw-bold mb-3">Hành động ứng tuyển</h3>

            {applicationId ? (
              <div className="alert alert-success d-flex align-items-center gap-2">
                <i className="bi bi-file-earmark-check-fill fs-5" />
                <span>Đây là JD bạn đã dùng để ứng tuyển.</span>
              </div>
            ) : applied ? (
              <div className="alert alert-success d-flex align-items-center gap-2">
                <i className="bi bi-check-circle-fill fs-5" />
                <span>Bạn đã gửi hồ sơ ứng tuyển thành công!</span>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary w-100 py-2 fw-semibold rounded-pill mb-2"
                onClick={() => {
                  if (user?.role !== ROLE.CANDIDATE)
                    setActionError('Vui lòng đăng nhập bằng tài khoản ứng viên.')
                  else setShowApply(true)
                }}
              >
                <i className="bi bi-send me-2" /> Nộp hồ sơ ngay
              </button>
            )}

            {!applicationId && (
              <button
                type="button"
                className="btn btn-outline-secondary w-100 py-2 rounded-pill mb-2"
                onClick={() => {
                  if (!user) return setActionError('Vui lòng đăng nhập để lưu việc làm.')
                  toggleFavoriteJobApi(job.id)
                    .then((response) => setSaved(response.data.favorite))
                    .catch((cause) => setActionError(cause.message))
                }}
              >
                <i className={`bi ${saved ? 'bi-bookmark-fill' : 'bi-bookmark'} me-2`} />{' '}
                {saved ? 'Đã lưu việc làm' : 'Lưu tin việc làm'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline-danger w-100 py-2 rounded-pill mb-3"
              onClick={() => {
                if (!user) {
                  setActionError('Vui lòng đăng nhập để gửi báo cáo vi phạm.')
                  return
                }
                setActionError('')
                setReportSuccess('')
                setShowReport((prev) => !prev)
              }}
            >
              <i className="bi bi-flag me-2" /> Báo cáo tin tuyển dụng
            </button>
            {actionError && <div className="alert alert-danger small">{actionError}</div>}
            {reportSuccess && (
              <div className="alert alert-success small">
                <i className="bi bi-check-circle-fill me-1" />
                {reportSuccess}
              </div>
            )}
            {showReport && (
              <form
                className="apply-form mb-3"
                onSubmit={async (event) => {
                  event.preventDefault()
                  if (reportContent.trim().length < 10) {
                    setActionError('Nội dung báo cáo phải có ít nhất 10 ký tự.')
                    return
                  }
                  setReportSubmitting(true)
                  setActionError('')
                  try {
                    await submitReportApi({
                      reportType,
                      content: reportContent.trim(),
                      entityType: reportType === 'COMPANY' ? 'COMPANY' : 'JOB',
                      entityId: job.id,
                    })
                    setShowReport(false)
                    setReportContent('')
                    setReportSuccess(
                      'Đã gửi báo cáo vi phạm. Quản trị viên sẽ xem xét và phản hồi qua thông báo.',
                    )
                  } catch (cause) {
                    setActionError(
                      cause instanceof Error ? cause.message : 'Không thể gửi báo cáo.',
                    )
                  } finally {
                    setReportSubmitting(false)
                  }
                }}
              >
                <h4>
                  <i className="bi bi-shield-exclamation text-danger me-1" /> Báo cáo vi
                  phạm / Phản hồi
                </h4>
                <select
                  aria-label="Loại báo cáo"
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                >
                  <option value="JOB">Tin tuyển dụng vi phạm / Sai sự thật</option>
                  <option value="COMPANY">Doanh nghiệp đáng ngờ / Thu phí</option>
                  <option value="OTHER">Phản hồi khác về tin tuyển dụng</option>
                </select>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  maxLength={5000}
                  value={reportContent}
                  onChange={(e) => setReportContent(e.target.value)}
                  placeholder="Mô tả chi tiết dấu hiệu vi phạm hoặc nội dung cần phản hồi (ít nhất 10 ký tự)..."
                />
                <div>
                  <button type="button" onClick={() => setShowReport(false)}>
                    Hủy
                  </button>
                  <button
                    className="btn btn-danger"
                    disabled={reportSubmitting}
                    type="submit"
                  >
                    {reportSubmitting ? 'Đang gửi...' : 'Gửi báo cáo'}
                  </button>
                </div>
              </form>
            )}
            {showApply && (
              <form
                className="apply-form"
                onSubmit={handleSubmit(async (values) => {
                  try {
                    await applyToJobApi(job.id, Number(values.cvId), values.coverLetter)
                    setApplied(true)
                    setShowApply(false)
                    setActionError('')
                  } catch (cause) {
                    setActionError(
                      cause instanceof Error ? cause.message : 'Không thể nộp hồ sơ.',
                    )
                  }
                })}
              >
                <h4>Chọn CV ứng tuyển</h4>
                {cvs.length === 0 ? (
                  <p>Bạn chưa có CV. Hãy tải CV trước khi ứng tuyển.</p>
                ) : (
                  <>
                    <select
                      aria-label="Chọn CV ứng tuyển"
                      title="Chọn CV ứng tuyển"
                      {...register('cvId', { required: true })}
                      defaultValue=""
                    >
                      <option value="" disabled>
                        Chọn CV
                      </option>
                      {cvs.map((cv) => (
                        <option value={cv.id} key={cv.id}>
                          {cv.displayName}
                          {cv.isDefault ? ' (Mặc định)' : ''}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={4}
                      placeholder="Thư giới thiệu (không bắt buộc)"
                      {...register('coverLetter')}
                    />
                    <div>
                      <button type="button" onClick={() => setShowApply(false)}>
                        Hủy
                      </button>
                      <button
                        className="btn btn-success"
                        disabled={isSubmitting}
                        type="submit"
                      >
                        {isSubmitting ? 'Đang gửi...' : 'Xác nhận nộp'}
                      </button>
                    </div>
                  </>
                )}
              </form>
            )}

            <hr className="text-muted my-3" />

            <div className="company-summary">
              <h4 className="h6 fw-bold mb-2">Thông tin công ty</h4>
              <p className="small text-muted mb-1">
                <strong>Tên:</strong> {job.company}
              </p>
              <p className="small text-muted mb-1">
                <strong>Trụ sở:</strong> {job.location}
              </p>
              <p className="small text-muted mb-0">
                <strong>Quy mô:</strong> 50 - 150 nhân viên
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
