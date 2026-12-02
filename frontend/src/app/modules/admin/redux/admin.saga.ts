import { call, put, takeLatest } from 'redux-saga/effects'
import {
  createAdminCatalogApi,
  getAdminDashboardApi,
  listAdminAuditLogsApi,
  listAdminCatalogsApi,
  listAdminJobsApi,
  listAdminReportsApi,
  moderateAdminJobApi,
  resolveAdminReportApi,
  toggleAdminCatalogApi,
} from '../../../apis/admin/admin-management.api'
import { ADMIN_ACTIONS, adminActions } from './admin.redux'

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Không thể thực hiện yêu cầu.'
function* dashboardWorker(action: ReturnType<typeof adminActions.dashboardLoad>) {
  try {
    yield put(adminActions.requestStarted())
    const data: Awaited<ReturnType<typeof getAdminDashboardApi>> = yield call(
      getAdminDashboardApi,
      action.payload,
    )
    yield put(adminActions.dashboardLoaded(data))
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* jobsWorker(action: ReturnType<typeof adminActions.jobsLoad>) {
  try {
    yield put(adminActions.requestStarted())
    const data: Awaited<ReturnType<typeof listAdminJobsApi>> = yield call(
      listAdminJobsApi,
      action.payload,
    )
    yield put(adminActions.jobsLoaded(data))
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* moderateWorker(action: ReturnType<typeof adminActions.jobModerate>) {
  try {
    yield put(adminActions.requestStarted())
    yield call(moderateAdminJobApi, action.payload)
    yield put(adminActions.requestSucceeded('Đã cập nhật trạng thái tin tuyển dụng.'))
    yield put(adminActions.jobsLoad({}))
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* auditLogsWorker(action: ReturnType<typeof adminActions.auditLogsLoad>) {
  try {
    yield put(adminActions.requestStarted())
    const data: Awaited<ReturnType<typeof listAdminAuditLogsApi>> = yield call(
      listAdminAuditLogsApi,
      action.payload,
    )
    yield put(adminActions.auditLogsLoaded(data))
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* catalogsWorker() {
  try {
    yield put(adminActions.requestStarted())
    const data: Awaited<ReturnType<typeof listAdminCatalogsApi>> =
      yield call(listAdminCatalogsApi)
    yield put(adminActions.catalogsLoaded(data))
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* catalogCreateWorker(action: ReturnType<typeof adminActions.catalogCreate>) {
  try {
    yield put(adminActions.requestStarted())
    yield call(createAdminCatalogApi, action.payload)
    yield put(adminActions.requestSucceeded('Đã tạo danh mục mới.'))
    yield put(adminActions.catalogsLoad())
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* catalogToggleWorker(action: ReturnType<typeof adminActions.catalogToggle>) {
  try {
    yield put(adminActions.requestStarted())
    yield call(toggleAdminCatalogApi, action.payload)
    yield put(adminActions.requestSucceeded('Đã cập nhật trạng thái danh mục.'))
    yield put(adminActions.catalogsLoad())
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* reportsWorker(action: ReturnType<typeof adminActions.reportsLoad>) {
  try {
    yield put(adminActions.requestStarted())
    const data: Awaited<ReturnType<typeof listAdminReportsApi>> = yield call(
      listAdminReportsApi,
      action.payload,
    )
    yield put(adminActions.reportsLoaded(data))
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}
function* reportUpdateWorker(action: ReturnType<typeof adminActions.reportUpdate>) {
  try {
    yield put(adminActions.requestStarted())
    yield call(resolveAdminReportApi, action.payload)
    yield put(adminActions.requestSucceeded('Đã lưu kết quả xử lý báo cáo.'))
    yield put(adminActions.reportsLoad({}))
  } catch (error) {
    yield put(adminActions.requestFailed(errorMessage(error)))
  }
}

export function* adminSaga() {
  yield takeLatest(ADMIN_ACTIONS.DASHBOARD_LOAD, dashboardWorker)
  yield takeLatest(ADMIN_ACTIONS.JOBS_LOAD, jobsWorker)
  yield takeLatest(ADMIN_ACTIONS.JOB_MODERATE, moderateWorker)
  yield takeLatest(ADMIN_ACTIONS.AUDIT_LOGS_LOAD, auditLogsWorker)
  yield takeLatest(ADMIN_ACTIONS.CATALOGS_LOAD, catalogsWorker)
  yield takeLatest(ADMIN_ACTIONS.CATALOG_CREATE, catalogCreateWorker)
  yield takeLatest(ADMIN_ACTIONS.CATALOG_TOGGLE, catalogToggleWorker)
  yield takeLatest(ADMIN_ACTIONS.REPORTS_LOAD, reportsWorker)
  yield takeLatest(ADMIN_ACTIONS.REPORT_UPDATE, reportUpdateWorker)
}
