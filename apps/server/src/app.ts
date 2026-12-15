import Fastify from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import { env } from './config/env.js'
import { pool } from './db/pool.js'
import { authRoutes } from './auth/routes.js'
import { registrationRoutes } from './registration/routes.js'

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
    bodyLimit: 1_048_576,
    trustProxy: env.TRUST_PROXY ? env.TRUST_PROXY.split(',').map((value) => value.trim()) : false,
  })

  await app.register(helmet)
  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    credentials: true,
  })
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' })

  await app.register(authRoutes, { prefix: '/api/v1/auth' })
  await app.register(registrationRoutes, { prefix: '/api/v1/auth' })

  app.get('/health/live', async () => ({
    status: 'ok',
    service: 'huoyan-api',
  }))

  app.get('/health/ready', async (_request, reply) => {
    if (!pool) {
      return reply.code(503).send({
        status: 'not_ready',
        reason: 'DATABASE_URL is not configured',
      })
    }

    try {
      await pool.query('SELECT 1')
      return { status: 'ready', database: 'connected' }
    } catch (error) {
      app.log.error({ err: error }, 'Database readiness check failed')
      return reply.code(503).send({
        status: 'not_ready',
        database: 'disconnected',
      })
    }
  })

  app.addHook('onClose', async () => {
    await pool?.end()
  })

  return app
}
