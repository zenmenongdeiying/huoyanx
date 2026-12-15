import type { FastifyPluginAsync } from 'fastify'
import { createHash, randomInt } from 'node:crypto'
import { z } from 'zod'
import { pool } from '../db/pool.js'
import { requireAdmin } from '../auth/routes.js'
import { hashPassword } from '../security/password.js'
import { createUserAccount } from '../users/create-user.js'
import { createArithmeticChallenge, hashChallengeValue, isValidMainlandMobile } from './challenge.js'

const issueSchema = z.object({ phone: z.string().refine(isValidMainlandMobile) })
const registerSchema = z.object({
  phone: z.string().refine(isValidMainlandMobile),
  password: z.string().min(6).max(20),
  confirmPassword: z.string().min(6).max(20),
  challengeId: z.string().uuid(),
  registrationCode: z.string().regex(/^\d{4}$/),
  arithmeticAnswer: z.string().regex(/^\d{1,2}$/),
  referralCode: z.string().trim().max(33).optional(),
})

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

async function getSettings() {
  if (!pool) return null
  const result = await pool.query<{ open_registration: boolean; referral_code_required: boolean }>(
    'SELECT open_registration, referral_code_required FROM system_settings WHERE id = 1',
  )
  return result.rows[0] ?? null
}

export const registrationRoutes: FastifyPluginAsync = async (app) => {
  app.get('/user/registration-options', async (_request, reply) => {
    const settings = await getSettings()
    if (!settings) return reply.code(503).send({ error: '系统设置暂不可用' })
    return {
      openRegistration: settings.open_registration,
      referralCodeRequired: settings.referral_code_required,
    }
  })
  const settingsSchema = z.object({
    openRegistration: z.boolean(),
    referralCodeRequired: z.boolean(),
  })

  app.get('/admin/registration-settings', { preHandler: requireAdmin }, async (_request, reply) => {
    const settings = await getSettings()
    if (!settings) return reply.code(503).send({ error: '系统设置暂不可用' })
    return {
      openRegistration: settings.open_registration,
      referralCodeRequired: settings.referral_code_required,
    }
  })

  app.put('/admin/registration-settings', { preHandler: requireAdmin }, async (request, reply) => {
    if (!pool) return reply.code(503).send({ error: '服务暂不可用' })
    const parsed = settingsSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: '设置内容不正确' })
    const result = await pool.query(
      `UPDATE system_settings
       SET open_registration = $1, referral_code_required = $2, updated_at = now()
       WHERE id = 1
       RETURNING open_registration, referral_code_required`,
      [parsed.data.openRegistration, parsed.data.referralCodeRequired],
    )
    const settings = result.rows[0]
    return {
      openRegistration: settings.open_registration,
      referralCodeRequired: settings.referral_code_required,
    }
  })

  app.post('/user/registration-challenge', async (request, reply) => {
    if (!pool) return reply.code(503).send({ error: '服务暂不可用' })
    const parsed = issueSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: '手机号格式不正确' })
    const { phone } = parsed.data
    const settings = await getSettings()
    if (!settings?.open_registration) return reply.code(403).send({ error: '当前暂未开放注册' })

    const existing = await pool.query<{ status: string }>(
      'SELECT status FROM users WHERE phone = $1',
      [phone],
    )
    if (existing.rows[0]?.status === 'deleted') {
      return reply.code(400).send({ error: '该手机号无法使用' })
    }

    const ip = request.ip
    const keys = [
      { scope: 'phone', hash: digest(phone) },
      { scope: 'ip', hash: digest(ip) },
    ].sort((a, b) => a.hash.localeCompare(b.hash))

    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      for (const key of keys) {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${key.scope}:${key.hash}`])
        await client.query(
          `INSERT INTO registration_rate_limits(scope, key_hash)
           VALUES ($1, $2)
           ON CONFLICT (scope, key_hash, request_date) DO NOTHING`,
          [key.scope, key.hash],
        )
      }

      const limits = await client.query<{
        scope: string
        request_count: number
        last_requested_at: Date | null
      }>(
        `SELECT scope, request_count, last_requested_at
         FROM registration_rate_limits
         WHERE request_date = CURRENT_DATE
           AND ((scope = 'phone' AND key_hash = $1) OR (scope = 'ip' AND key_hash = $2))
         FOR UPDATE`,
        [digest(phone), digest(ip)],
      )

      const now = Date.now()
      let retryAfter = 0
      for (const limit of limits.rows) {
        if (limit.request_count >= 3) {
          await client.query('ROLLBACK')
          return reply.code(429).send({ error: '今日获取次数已用完，请明天再试' })
        }
        if (limit.request_count > 0 && limit.last_requested_at) {
          const waitSeconds = limit.request_count === 1 ? 60 : 120
          const remaining = Math.ceil(
            (limit.last_requested_at.getTime() + waitSeconds * 1000 - now) / 1000,
          )
          retryAfter = Math.max(retryAfter, remaining)
        }
      }
      if (retryAfter > 0) {
        await client.query('ROLLBACK')
        return reply.code(429).send({ error: `请等待${retryAfter}秒后重新获取`, retryAfter })
      }

      await client.query(
        `UPDATE registration_rate_limits
         SET request_count = request_count + 1, last_requested_at = now()
         WHERE request_date = CURRENT_DATE
           AND ((scope = 'phone' AND key_hash = $1) OR (scope = 'ip' AND key_hash = $2))`,
        [digest(phone), digest(ip)],
      )

      await client.query(
        'UPDATE registration_challenges SET used_at = now() WHERE phone = $1 AND used_at IS NULL',
        [phone],
      )
      const arithmetic = createArithmeticChallenge()
      const code = String(randomInt(1000, 10_000))
      const challenge = await client.query<{ id: string }>(
        `INSERT INTO registration_challenges(phone, code_hash, answer_hash, expires_at)
         VALUES ($1, '', '', now() + interval '5 minutes')
         RETURNING id`,
        [phone],
      )
      const id = challenge.rows[0]?.id
      if (!id) throw new Error('无法创建注册验证，请稍后重试')
      await client.query(
        `UPDATE registration_challenges
         SET code_hash = $2, answer_hash = $3
         WHERE id = $1`,
        [id, hashChallengeValue(id, code), hashChallengeValue(id, arithmetic.answer)],
      )
      await client.query('COMMIT')
      const remainingToday = Math.max(0, Math.min(...limits.rows.map((limit) => 2 - limit.request_count)))
      const nextRequestWaitSeconds = remainingToday > 0
        ? Math.max(...limits.rows.map((limit) => limit.request_count === 0 ? 60 : 120))
        : null
      reply.header('Cache-Control', 'no-store')
      return {
        challengeId: id,
        registrationCode: code,
        question: arithmetic.question,
        expiresInSeconds: 300,
        remainingToday,
        nextRequestWaitSeconds,
      }
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  })

  app.post('/user/register', async (request, reply) => {
    if (!pool) return reply.code(503).send({ error: '服务暂不可用' })
    const parsed = registerSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: '注册信息格式不正确' })
    const { phone, password, confirmPassword, challengeId, registrationCode, arithmeticAnswer, referralCode } = parsed.data
    if (password !== confirmPassword) return reply.code(400).send({ error: '两次输入的密码不一致' })
    if (!isValidMainlandMobile(phone)) return reply.code(400).send({ error: '手机号格式不正确' })

    const settings = await getSettings()
    if (!settings?.open_registration) return reply.code(403).send({ error: '当前暂未开放注册' })
    if (settings.referral_code_required && !referralCode) {
      return reply.code(400).send({ error: '请填写推荐码' })
    }
    if (!settings.referral_code_required && referralCode) {
      return reply.code(400).send({ error: '当前未开放推荐码注册' })
    }
    if (referralCode && !/^[A-HJ-NP-Z]\d{3,32}$/.test(referralCode.trim().toUpperCase())) {
      return reply.code(400).send({ error: '推荐码格式不正确' })
    }

    const passwordHash = await hashPassword(password)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const challengeResult = await client.query<{
        phone: string
        code_hash: string
        answer_hash: string
        expires_at: Date
        used_at: Date | null
      }>(
        `SELECT phone, code_hash, answer_hash, expires_at, used_at
         FROM registration_challenges
         WHERE id = $1
         FOR UPDATE`,
        [challengeId],
      )
      const challenge = challengeResult.rows[0]
      if (!challenge || challenge.phone.trim() !== phone || challenge.used_at || challenge.expires_at <= new Date()) {
        await client.query('ROLLBACK')
        return reply.code(400).send({ error: '注册匹配码已失效，请重新获取' })
      }
      if (
        challenge.code_hash !== hashChallengeValue(challengeId, registrationCode) ||
        challenge.answer_hash !== hashChallengeValue(challengeId, arithmeticAnswer)
      ) {
        await client.query('ROLLBACK')
        return reply.code(400).send({ error: '真人验证或注册匹配码错误' })
      }

      const existing = await client.query<{ status: string }>(
        'SELECT status FROM users WHERE phone = $1',
        [phone],
      )
      if (existing.rows[0]?.status === 'deleted') {
        await client.query('ROLLBACK')
        return reply.code(400).send({ error: '该手机号无法使用' })
      }
      if (existing.rows.length) {
        await client.query('ROLLBACK')
        return reply.code(400).send({ error: '注册信息无效，请检查后重试' })
      }

      const user = await createUserAccount(client, {
        phone,
        passwordHash,
        invitedByReferralCode: referralCode?.trim().toUpperCase(),
      }, { manageTransaction: false })
      await client.query('UPDATE registration_challenges SET used_at = now() WHERE id = $1', [challengeId])
      await client.query('COMMIT')
      return reply.code(201).send({ success: true, referralCode: user.referralCode })
    } catch (error) {
      await client.query('ROLLBACK')
      const message = error instanceof Error ? error.message : ''
      if (message.includes('推荐码') || message.includes('手机号')) {
        return reply.code(400).send({ error: message })
      }
      throw error
    } finally {
      client.release()
    }
  })
}
