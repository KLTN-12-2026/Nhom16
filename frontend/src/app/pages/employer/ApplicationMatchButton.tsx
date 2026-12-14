import { useEffect, useId, useRef, useState } from 'react'
import Modal from 'react-bootstrap/Modal'
import { Link } from 'react-router-dom'
import {
  getEmployerCvJobComparisonApi,
  requestEmployerCvJobComparisonApi,
  type CvJobComparison,
} from '../../apis/ai'
import { ApiClientError } from '../../apis/fetch-api'
import type { ApplicationData } from '../../apis/recruitment'
import CriteriaColumn from './CriteriaColumn'
import '../../../styles/recruitment-ai.scss'

type MatchState =
  | { kind: 'closed' | 'submitting' | 'queued' | 'processing' | 'waiting' }
  | { kind: 'error'; message: string; code?: string }
  | { kind: 'result'; comparison: CvJobComparison }

const CHECK_INTERVAL_MS = 2200
const CHECK_WINDOW_MS = 200_000

const waitForNextCheck = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const finish = () => {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    const timer = window.setTimeout(finish, CHECK_INTERVAL_MS)
    signal.addEventListener('abort', finish, { once: true })
  })

export default function ApplicationMatchButton({
  application,
}: {
  application: ApplicationData
}) {
  const [state, setState] = useState<MatchState>({ kind: 'closed' })
  const activeRun = useRef<AbortController | null>(null)
  const titleId = useId()
  const descriptionId = useId()
  const { candidate, cv, job } = application

  useEffect(() => () => activeRun.current?.abort(), [])

  const close = () => {
    activeRun.current?.abort()
    activeRun.current = null
    setState({ kind: 'closed' })
  }

  const compare = async () => {
    if (activeRun.current) return
    const run = new AbortController()
    activeRun.current = run
    setState({ kind: 'submitting' })

    try {
      let { data: comparison } = await requestEmployerCvJobComparisonApi(cv.id, job.id)
      const deadline = Date.now() + CHECK_WINDOW_MS
      while (
        !run.signal.aborted &&
        (comparison.status === 'PENDING' || comparison.status === 'PROCESSING') &&
        Date.now() < deadline
      ) {
        setState({ kind: comparison.status === 'PENDING' ? 'queued' : 'processing' })
        await waitForNextCheck(run.signal)
        if (run.signal.aborted) return

        const { data } = await getEmployerCvJobComparisonApi(cv.id, job.id)
        if (data?.id === comparison.id) comparison = data
      }

      if (run.signal.aborted) return
      if (comparison.status === 'COMPLETED') {
        setState({ kind: 'result', comparison })
      } else if (comparison.status === 'FAILED') {
        setState({
          kind: 'error',
          message: comparison.errorMessage || 'AI chưa thể hoàn tất so khớp CV với JD.',
        })
      } else {
        setState({ kind: 'waiting' })
      }
    } catch (error) {
      if (run.signal.aborted) return
      setState({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Không thể so khớp CV với JD.',
        code: error instanceof ApiClientError ? error.code : undefined,
      })
    } finally {
      if (activeRun.current === run) activeRun.current = null
    }
  }

  return (
    <>
      <button
        className="application-action"
        type="button"
        aria-haspopup="dialog"
        onClick={() => void compare()}
      >
        <i className="bi bi-intersect" aria-hidden="true" />
        So khớp JD với CV
      </button>

      <Modal
        show={state.kind !== 'closed'}
        onHide={close}
        size="xl"
        scrollable
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <Modal.Header closeButton closeLabel="Đóng">
          <div>
            <Modal.Title as="h2" id={titleId} className="fs-5">
              So khớp JD với CV
            </Modal.Title>
            <p id={descriptionId} className="text-body-secondary mb-0">
              {candidate?.fullName || 'Ứng viên'} · {job.title} · CV {cv.displayName}
            </p>
          </div>
        </Modal.Header>
        <Modal.Body>
          {['submitting', 'queued', 'processing'].includes(state.kind) && (
            <p className="d-flex align-items-center gap-2 mb-0" role="status">
              <span
                className="spinner-border spinner-border-sm text-success"
                aria-hidden="true"
              />
              {state.kind === 'queued'
                ? 'Đang chờ lượt đối chiếu…'
                : state.kind === 'processing'
                  ? 'AI đang đối chiếu CV với JD…'
                  : 'Đang gửi yêu cầu đối chiếu…'}
            </p>
          )}
          {state.kind === 'error' && (
            <div>
              <p className="text-danger" role="alert">
                {state.message}
              </p>
              {state.code === 'JD_ANALYSIS_REQUIRED' && (
                <Link
                  className="btn btn-outline-success me-2"
                  to="/employer/ai/jd-analysis"
                >
                  Mở AI phân tích JD
                </Link>
              )}
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => void compare()}
              >
                Thử lại
              </button>
            </div>
          )}
          {state.kind === 'waiting' && (
            <div>
              <p role="status">AI vẫn đang xử lý. Bạn có thể kiểm tra lại sau.</p>
              <button
                type="button"
                className="btn btn-outline-success"
                onClick={() => void compare()}
              >
                Kiểm tra lại
              </button>
            </div>
          )}
          {state.kind === 'result' && (
            <>
              <p role="status" className="fw-semibold mb-2">
                {state.comparison.matchScore != null
                  ? `Điểm tham khảo ${state.comparison.matchScore}/100`
                  : 'Đã hoàn tất đối chiếu'}
              </p>
              <p className="text-body-secondary small">
                Kết quả dùng để tham khảo khi xem xét hồ sơ.
              </p>
              <div className="ai-comparison-grid">
                <CriteriaColumn
                  title="Đã đáp ứng"
                  icon="bi-check2"
                  items={state.comparison.metCriteria}
                  tone="met"
                  hint="Có bằng chứng rõ trong CV"
                />
                <CriteriaColumn
                  title="Đáp ứng một phần"
                  icon="bi-circle-half"
                  items={state.comparison.partialCriteria}
                  tone="partial"
                  hint="Có liên quan nhưng chưa đầy đủ"
                />
                <CriteriaColumn
                  title="Chưa thấy bằng chứng"
                  icon="bi-exclamation"
                  items={state.comparison.missingCriteria}
                  tone="missing"
                  hint="Chưa tìm thấy bằng chứng trong CV"
                />
              </div>
              {state.comparison.explanation && (
                <section className="mt-3">
                  <h3 className="fs-6">Nhận định tổng quan</h3>
                  <p className="mb-0">{state.comparison.explanation}</p>
                </section>
              )}
            </>
          )}
        </Modal.Body>
      </Modal>
    </>
  )
}
