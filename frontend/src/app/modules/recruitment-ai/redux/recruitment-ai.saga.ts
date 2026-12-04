import { call, delay, put, takeLatest } from 'redux-saga/effects'
import {
  deleteCvJobComparisonApi,
  deleteJdAnalysisApi,
  getCvJobComparisonApi,
  listCvJobComparisonsApi,
  listJdAnalysesApi,
  requestCvJobComparisonApi,
  requestJdAnalysisApi,
  scoreCvJobComparisonApi,
} from '../../../apis/ai'
import { ApiClientError } from '../../../apis/fetch-api'
import { AI_ACTIONS } from './recruitment-ai.redux'
const message = (e: unknown) =>
  e instanceof ApiClientError ? e.message : 'Không thể kết nối dịch vụ AI.'
function* listJd(): Generator<any, void, any> {
  try {
    const r = yield call(listJdAnalysesApi)
    yield put({ type: AI_ACTIONS.JD_LIST_SUCCEEDED, payload: r.data })
  } catch (e) {
    yield put({ type: AI_ACTIONS.FAILED, payload: message(e) })
  }
}
function* requestJd(action: any): Generator<any, void, any> {
  try {
    let r = yield call(requestJdAnalysisApi, action.payload.jobId, action.payload.force)
    yield put({ type: AI_ACTIONS.JD_UPDATED, payload: r.data })
    for (let i = 0; i < 60 && ['PENDING', 'PROCESSING'].includes(r.data.status); i++) {
      yield delay(2500)
      const list = yield call(listJdAnalysesApi)
      yield put({ type: AI_ACTIONS.JD_LIST_SUCCEEDED, payload: list.data })
      r = { data: list.data.find((x: any) => x.id === r.data.id) || r.data }
    }
  } catch (e) {
    yield put({ type: AI_ACTIONS.FAILED, payload: message(e) })
  }
}
function* deleteJd(action: any): Generator<any, void, any> {
  try {
    const r = yield call(deleteJdAnalysisApi, action.payload.id)
    yield put({ type: AI_ACTIONS.JD_DELETED, payload: r.data })
  } catch (e) {
    yield put({ type: AI_ACTIONS.FAILED, payload: message(e) })
  }
}
function* listMatches(): Generator<any, void, any> {
  try {
    const r = yield call(listCvJobComparisonsApi)
    yield put({ type: AI_ACTIONS.MATCH_LIST_SUCCEEDED, payload: r.data })
  } catch (e) {
    yield put({ type: AI_ACTIONS.FAILED, payload: message(e) })
  }
}
function* requestMatch(action: any): Generator<any, void, any> {
  try {
    let r = yield call(
      requestCvJobComparisonApi,
      action.payload.cvId,
      action.payload.jobId,
      action.payload.force,
    )
    yield put({ type: AI_ACTIONS.MATCH_UPDATED, payload: r.data })
    for (let i = 0; i < 60 && ['PENDING', 'PROCESSING'].includes(r.data.status); i++) {
      yield delay(2500)
      const current = yield call(
        getCvJobComparisonApi,
        action.payload.cvId,
        action.payload.jobId,
      )
      if (current.data) {
        r = current
        yield put({ type: AI_ACTIONS.MATCH_UPDATED, payload: r.data })
      }
    }
  } catch (e) {
    yield put({ type: AI_ACTIONS.FAILED, payload: message(e) })
  }
}
function* scoreMatch(action: any): Generator<any, void, any> {
  try {
    const r = yield call(scoreCvJobComparisonApi, action.payload.id)
    yield put({ type: AI_ACTIONS.MATCH_UPDATED, payload: r.data })
  } catch (e) {
    yield put({ type: AI_ACTIONS.FAILED, payload: message(e) })
  }
}
function* deleteMatch(action: any): Generator<any, void, any> {
  try {
    const r = yield call(deleteCvJobComparisonApi, action.payload.id)
    yield put({ type: AI_ACTIONS.MATCH_DELETED, payload: r.data })
  } catch (e) {
    yield put({ type: AI_ACTIONS.FAILED, payload: message(e) })
  }
}
export function* recruitmentAiSaga() {
  yield takeLatest(AI_ACTIONS.JD_LIST_REQUESTED, listJd)
  yield takeLatest(AI_ACTIONS.JD_REQUESTED, requestJd)
  yield takeLatest(AI_ACTIONS.JD_DELETE_REQUESTED, deleteJd)
  yield takeLatest(AI_ACTIONS.MATCH_LIST_REQUESTED, listMatches)
  yield takeLatest(AI_ACTIONS.MATCH_REQUESTED, requestMatch)
  yield takeLatest(AI_ACTIONS.MATCH_SCORE_REQUESTED, scoreMatch)
  yield takeLatest(AI_ACTIONS.MATCH_DELETE_REQUESTED, deleteMatch)
}
