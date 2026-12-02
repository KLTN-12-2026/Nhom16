import { call, put, takeLatest } from 'redux-saga/effects'
import {
  listCandidateApplicationsApi,
  listEmployerApplicationsApi,
  listEmployerJobsApi,
  listFavoriteJobsApi,
} from '../../../apis/recruitment'
import { RECRUITMENT_ACTIONS, recruitmentActions } from './recruitment.redux'

function* employerJobsWorker() {
  try {
    const response: Awaited<ReturnType<typeof listEmployerJobsApi>> =
      yield call(listEmployerJobsApi)
    yield put(recruitmentActions.employerJobsLoaded(response.data))
  } catch (cause) {
    yield put(
      recruitmentActions.failed(
        cause instanceof Error ? cause.message : 'Không thể tải tin tuyển dụng.',
      ),
    )
  }
}
function* employerApplicationsWorker() {
  try {
    const response: Awaited<ReturnType<typeof listEmployerApplicationsApi>> = yield call(
      listEmployerApplicationsApi,
    )
    yield put(recruitmentActions.employerApplicationsLoaded(response.data))
  } catch (cause) {
    yield put(
      recruitmentActions.failed(
        cause instanceof Error ? cause.message : 'Không thể tải hồ sơ ứng tuyển.',
      ),
    )
  }
}
function* candidateApplicationsWorker() {
  try {
    const response: Awaited<ReturnType<typeof listCandidateApplicationsApi>> = yield call(
      listCandidateApplicationsApi,
    )
    yield put(recruitmentActions.candidateApplicationsLoaded(response.data))
  } catch (cause) {
    yield put(
      recruitmentActions.failed(
        cause instanceof Error ? cause.message : 'Không thể tải việc đã ứng tuyển.',
      ),
    )
  }
}
function* savedJobsWorker() {
  try {
    const response: Awaited<ReturnType<typeof listFavoriteJobsApi>> =
      yield call(listFavoriteJobsApi)
    yield put(
      recruitmentActions.savedJobsLoaded(
        response.data.map((item) => ({ ...item.job, savedAt: item.createdAt })),
      ),
    )
  } catch (cause) {
    yield put(
      recruitmentActions.failed(
        cause instanceof Error ? cause.message : 'Không thể tải việc đã lưu.',
      ),
    )
  }
}
export function* recruitmentSaga() {
  yield takeLatest(RECRUITMENT_ACTIONS.EMPLOYER_JOBS_LOAD, employerJobsWorker)
  yield takeLatest(
    RECRUITMENT_ACTIONS.EMPLOYER_APPLICATIONS_LOAD,
    employerApplicationsWorker,
  )
  yield takeLatest(
    RECRUITMENT_ACTIONS.CANDIDATE_APPLICATIONS_LOAD,
    candidateApplicationsWorker,
  )
  yield takeLatest(RECRUITMENT_ACTIONS.SAVED_JOBS_LOAD, savedJobsWorker)
}
