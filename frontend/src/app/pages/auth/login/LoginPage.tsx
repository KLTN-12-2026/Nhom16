import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { ROUTE } from '../../../constants/route.constant'
import { authActions } from '../../../modules/auth/redux'
import { useRecaptcha } from '../../../provider/external-auth-provider'
import { useAppDispatch, useAppSelector } from '../../../store/hooks'
import { AuthShell } from '../components/auth-shell'
import { GoogleAuthButton } from '../components/google-auth-button'
import { PasswordInput } from '../components/password-input'

export default function LoginPage() {
  const { register, handleSubmit, watch } = useForm<{
    email: string
    password: string
    remember: boolean
  }>({ defaultValues: { email: '', password: '', remember: false } })
  const dispatch = useAppDispatch()
  const { error, googleChallenge, submitting, user } = useAppSelector(
    (state) => state.auth,
  )
  const executeRecaptcha = useRecaptcha()
  const navigate = useNavigate()
  const location = useLocation()
  const canSubmit = Boolean(watch('email')?.trim() && watch('password') && !submitting)

  useEffect(() => {
    dispatch(authActions.feedbackCleared())
  }, [dispatch])

  useEffect(() => {
    if (!user) return
    const destination =
      (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
      ROUTE.HOME
    navigate(destination, { replace: true })
  }, [location.state, navigate, user])

  useEffect(() => {
    if (googleChallenge) navigate(ROUTE.GOOGLE_COMPLETE)
  }, [googleChallenge, navigate])

  const submit = async ({ email, password }: { email: string; password: string }) => {
    try {
      const token = await executeRecaptcha('login')
      if (!token) throw new Error('Vui lòng cấu hình reCAPTCHA trước khi đăng nhập.')
      dispatch(authActions.loginRequested({ email, password, recaptchaToken: token }))
    } catch (caught) {
      dispatch(authActions.authFailed((caught as Error).message))
    }
  }

  const handleGoogle = async (credential: string) => {
    try {
      const token = await executeRecaptcha('google_login')
      if (!token) throw new Error('Vui lòng cấu hình reCAPTCHA trước khi đăng nhập.')
      dispatch(authActions.googleStartRequested({ credential, recaptchaToken: token }))
    } catch (caught) {
      dispatch(authActions.authFailed((caught as Error).message))
    }
  }

  return (
    <AuthShell
      title="Chào mừng bạn trở lại"
      description="Đăng nhập để tiếp tục công việc đang theo dõi."
    >
      <GoogleAuthButton onCredential={handleGoogle} />
      <div className="auth-divider">
        <span>hoặc dùng email</span>
      </div>
      {error && (
        <div className="auth-alert" role="alert">
          {error}
        </div>
      )}
      <form className="auth-form" onSubmit={handleSubmit(submit)}>
        <label>
          Email
          <input
            type="email"
            {...register('email', { required: true })}
            autoComplete="email"
            required
          />
        </label>
        <label>
          Mật khẩu
          <PasswordInput
            registration={register('password', { required: true })}
            autoComplete="current-password"
          />
        </label>
        <div className="auth-form__options">
          <label>
            <input type="checkbox" {...register('remember')} /> Ghi nhớ đăng nhập
          </label>
          <Link to={ROUTE.FORGOT_PASSWORD}>Quên mật khẩu?</Link>
        </div>
        <button
          className="btn btn-primary auth-submit"
          type="submit"
          disabled={!canSubmit}
        >
          {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
      <p className="auth-switch">
        Chưa có tài khoản? <Link to={ROUTE.REGISTER}>Đăng ký ngay</Link>
      </p>
    </AuthShell>
  )
}
