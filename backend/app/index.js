const { createApp } = require('./app')
const { redis } = require('./config')
const { initApiController } = require('./controller')
const { initCronTasks } = require('./cron')
const { closeDatabase, initDatabase } = require('./db')
const { initErrorMiddleware } = require('./middleware')
const { initQueue } = require('./queue')

const initRedis = async () => {
  if (redis.status === 'wait') await redis.connect()
  return redis
}

const buildControllerDependencies = ({ database, models, redisClient, queue }) => ({
  aiQueue: queue.aiQueue,
  cvQueue: queue.cvQueue,
  database,
  emailQueue: queue.emailQueue,
  models,
  redis: redisClient,
})

const initApplication = async () => {
  const [{ database, models }, redisClient] = await Promise.all([
    initDatabase(),
    initRedis(),
  ])
  const queue = initQueue()
  const cron = await initCronTasks({ models })
  const dependencies = buildControllerDependencies({
    database,
    models,
    queue,
    redisClient,
  })

  const app = createApp()
  initApiController(app, dependencies)
  initErrorMiddleware(app)

  return {
    app,
    async close() {
      await Promise.allSettled([
        cron.close(),
        closeDatabase(),
        queue.close(),
        redisClient.quit(),
      ])
    },
  }
}

module.exports = { buildControllerDependencies, initApplication }
