const path = require('node:path')

const dotenv = require('dotenv')

dotenv.config({ path: path.resolve(__dirname, '../../.env') })

const toNumber = (value, fallback) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const env = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  port: toNumber(process.env.PORT, 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  database: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: toNumber(process.env.DB_PORT, 3306),
    name: process.env.DB_NAME || 'tuyen_dung_ai',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    poolMax: toNumber(process.env.DB_POOL_MAX, 10),
    poolMin: toNumber(process.env.DB_POOL_MIN, 0),
    poolAcquireMs: toNumber(process.env.DB_POOL_ACQUIRE_MS, 30000),
    poolIdleMs: toNumber(process.env.DB_POOL_IDLE_MS, 10000),
    poolEvictMs: toNumber(process.env.DB_POOL_EVICT_MS, 1000),
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    keyPrefix: process.env.REDIS_KEY_PREFIX || 'tuyen_dung_ai:development:',
  },
  mail: {
    host: process.env.SMTP_HOST || '',
    port: toNumber(process.env.SMTP_PORT, 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.MAIL_FROM || 'TopCV <no-reply@example.com>',
    replyTo: process.env.MAIL_REPLY_TO || '',
  },
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  recaptcha: {
    secretKey: process.env.RECAPTCHA_SECRET_KEY || '',
    minimumScore: toNumber(process.env.RECAPTCHA_MIN_SCORE, 0.5),
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'ollama',
    ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    ollamaModel: process.env.OLLAMA_MODEL || 'qwen2.5:3b',
    requestTimeoutMs: toNumber(process.env.AI_REQUEST_TIMEOUT_MS, 120000),
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
    geminiBaseUrl:
      process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta',
    cvMaxCharacters: toNumber(process.env.AI_CV_MAX_CHARACTERS, 30000),
  },
  upload: {
    rootDirectory: path.resolve(__dirname, '../../uploads'),
    cvMaxBytes: toNumber(process.env.CV_UPLOAD_MAX_BYTES, 5 * 1024 * 1024),
  },
  auth: {
    accessSecret: process.env.JWT_ACCESS_SECRET || '',
    refreshSecret: process.env.JWT_REFRESH_SECRET || process.env.JWT_ACCESS_SECRET || '',
    accessTokenExpiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || '15m',
    refreshTokenExpiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',
    loginRateLimitWindowMs: toNumber(process.env.LOGIN_RATE_LIMIT_WINDOW_MS, 900000),
    loginRateLimitMax: toNumber(process.env.LOGIN_RATE_LIMIT_MAX, 10),
    refreshRateLimitWindowMs: toNumber(process.env.REFRESH_RATE_LIMIT_WINDOW_MS, 60000),
    refreshRateLimitMax: toNumber(process.env.REFRESH_RATE_LIMIT_MAX, 30),
    forgotPasswordRateLimitWindowMs: toNumber(
      process.env.FORGOT_PASSWORD_RATE_LIMIT_WINDOW_MS,
      900000,
    ),
    forgotPasswordRateLimitMax: toNumber(process.env.FORGOT_PASSWORD_RATE_LIMIT_MAX, 5),
    emailVerificationRateLimitWindowMs: toNumber(
      process.env.EMAIL_VERIFICATION_RATE_LIMIT_WINDOW_MS,
      900000,
    ),
    emailVerificationRateLimitMax: toNumber(
      process.env.EMAIL_VERIFICATION_RATE_LIMIT_MAX,
      5,
    ),
  },
})

module.exports = { env, toNumber }
