import type { PayloadAction } from '@reduxjs/toolkit'
import { call, put, takeEvery, takeLatest } from 'redux-saga/effects'

import {
  forgotPasswordApi,
  getCurrentUserApi,
  googleCompleteApi,
  googleResendApi,
  googleStartApi,
  loginApi,
  logoutApi,
  registerApi,
  resendVerificationApi,
  resetPasswordApi,
  verifyEmailApi,
} from '../../../apis/auth'
import { ApiClientError } from '../../../apis/fetch-api'
import type { ApiResponse } from '../../../model/api.model'
import type {
  AuthUser,
  ForgotPasswordPayload,
  GoogleChallenge,
  GoogleCompletePayload,
  GoogleResendPayload,
  GoogleStartPayload,
  LoginPayload,
  RegisterPayload,
  ResendVerificationPayload,
  ResetPasswordPayload,
  VerifyEmailPayload,
} from '../../../model/auth.model'
import { authActions } from './auth.slice'

const errorMessage = (error: unknown) => {
  if (error instanceof ApiClientError) {
    if (error.details && Object.keys(error.details).length > 0) {
      return error.message + ': ' + Object.values(error.details).join('; ')
    }
    return error.message
  }
  return 'Đã có lỗi xảy ra. Vui lòng thử lại.'
}

function* bootstrapWorker() {
  try {
    const response: ApiResponse<{ user: AuthUser }> = yield call(getCurrentUserApi)
    yield put(authActions.bootstrapFinished(response.data.user))
  } catch {
    yield put(authActions.bootstrapFinished(null))
  }
}

function* loginWorker(action: PayloadAction<LoginPayload>) {
  try {
    const response: ApiResponse<{ user: AuthUser }> = yield call(loginApi, action.payload)
    yield put(
      authActions.authSucceeded({ user: response.data.user, message: response.message }),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* registerWorker(action: PayloadAction<RegisterPayload>) {
  try {
    const response: ApiResponse<{ user: AuthUser }> = yield call(
      registerApi,
      action.payload,
    )
    yield put(
      authActions.registerSucceeded(
        response.message || 'Đăng ký thành công. Vui lòng kiểm tra email của bạn.',
      ),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* googleStartWorker(action: PayloadAction<GoogleStartPayload>) {
  try {
    const response: ApiResponse<GoogleChallenge> = yield call(
      googleStartApi,
      action.payload,
    )
    yield put(authActions.googleStartSucceeded(response.data))
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* googleCompleteWorker(action: PayloadAction<GoogleCompletePayload>) {
  try {
    const response: ApiResponse<{ user: AuthUser }> = yield call(
      googleCompleteApi,
      action.payload,
    )
    yield put(
      authActions.authSucceeded({ user: response.data.user, message: response.message }),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* googleResendWorker(action: PayloadAction<GoogleResendPayload>) {
  try {
    const response: ApiResponse<{ cooldownSeconds: number }> = yield call(
      googleResendApi,
      action.payload,
    )
    yield put(
      authActions.googleResendSucceeded(
        response.message || 'Mã xác minh mới đã được gửi.',
      ),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* forgotPasswordWorker(action: PayloadAction<ForgotPasswordPayload>) {
  try {
    const response: ApiResponse<never> = yield call(forgotPasswordApi, action.payload)
    yield put(
      authActions.recoverySucceeded(
        response.message || 'Nếu email tồn tại, hướng dẫn sẽ được gửi trong ít phút.',
      ),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* resetPasswordWorker(action: PayloadAction<ResetPasswordPayload>) {
  try {
    const response: ApiResponse<never> = yield call(resetPasswordApi, action.payload)
    yield put(
      authActions.recoverySucceeded(response.message || 'Đặt lại mật khẩu thành công.'),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* verifyEmailWorker(action: PayloadAction<VerifyEmailPayload>) {
  try {
    const response: ApiResponse<never> = yield call(verifyEmailApi, action.payload)
    yield put(
      authActions.recoverySucceeded(response.message || 'Xác minh email thành công.'),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* resendVerificationWorker(action: PayloadAction<ResendVerificationPayload>) {
  try {
    const response: ApiResponse<never> = yield call(resendVerificationApi, action.payload)
    yield put(
      authActions.recoverySucceeded(
        response.message || 'Email xác minh đã được gửi lại.',
      ),
    )
  } catch (error) {
    yield put(authActions.authFailed(errorMessage(error)))
  }
}

function* logoutWorker() {
  try {
    yield call(logoutApi)
  } finally {
    yield put(authActions.logoutFinished())
  }
}

export function* authSaga() {
  yield takeLatest(authActions.bootstrapRequested.type, bootstrapWorker)
  yield takeLatest(authActions.loginRequested.type, loginWorker)
  yield takeLatest(authActions.registerRequested.type, registerWorker)
  yield takeLatest(authActions.googleStartRequested.type, googleStartWorker)
  yield takeLatest(authActions.googleCompleteRequested.type, googleCompleteWorker)
  yield takeLatest(authActions.googleResendRequested.type, googleResendWorker)
  yield takeLatest(authActions.forgotPasswordRequested.type, forgotPasswordWorker)
  yield takeLatest(authActions.resetPasswordRequested.type, resetPasswordWorker)
  yield takeLatest(authActions.verifyEmailRequested.type, verifyEmailWorker)
  yield takeLatest(authActions.resendVerificationRequested.type, resendVerificationWorker)
  yield takeEvery(authActions.logoutRequested.type, logoutWorker)
}
