import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { env } from '../config/env.js'
import { pool } from '../db/pool.js'
import { verifyPassword } from '../security/password.js'
import { createSessionToken, hashSessionToken } from '../security/session.js'

const USER_COOKIE = 'hx_user_session'
const ADMIN_COOKIE = 'hx_admin_session'
const USER_SESSION_TTL_SECONDS = 60 * 60 * 24 * 365
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12
const MAX_LOGIN_FAILURES = 5

const userLoginSchema = z.object({
  phone: z.string().regex(/^\d{11}$/),
  password: z.string().min(6).max(20),
})

const adminLoginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
})

function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null
  for (const part of header.split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name && value.length) {
      try {
        return decodeURIComponent(value.join('='))
      } catch {
        return null
      }
    }
  }
  return null
}

function writeCookie(reply: FastifyReply, name: string, token: string, maxAge: number): void {
  const attributes = [
    `${name}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ]
  if (env.NODE_ENV === 'production') attributes.push('Secure')
  reply.header('Set-Cookie', attributes.join('; '))
}

function clearCookie(reply: FastifyReply, name: string): void {
  const attributes = [`${name}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0']
  if (env.NODE_ENV === 'production') attributes.push('Secure')
  reply.header('Set-Cookie', attributes.join('; '))
}

async function logLoginEvent(
  userId: string | null,
  phone: string,
  request: FastifyRequest,
  outcome: string,
): Promise<void> {
  if (!pool) return
  await pool.query(
    `INSERT INTO login_security_events(user_id, attempted_phone, ip_address, user_agent, outcome)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, phone, request.ip, request.headers['user-agent'] ?? null, outcome],
  )
}

async function recordLoginFailure(
  userId: string | null,
  phone: string,
  request: FastifyRequest,
): Promise<Date | null> {
  if (!pool) return null
  if (!userId) {
    await logLoginEvent(null, phone, request, 'unknown_account')
    return null
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const update = await client.query<{ failed_login_attempts: number; locked_until: Date | null }>(
      `UPDATE users
       SET failed_login_attempts = failed_login_attempts + 1,
           locked_until = CASE
             WHEN failed_login_attempts + 1 >= $2 THEN now() + interval '15 minutes'
             ELSE locked_until
           END
       WHERE id = $1
       RETURNING failed_login_attempts, locked_until`,
      [userId, MAX_LOGIN_FAILURES],
    )
    const state = update.rows[0]
    const outcome = state && state.failed_login_attempts >= MAX_LOGIN_FAILURES
      ? 'locked'
      : 'password_failed'
    await client.query(
      `INSERT INTO login_security_events(user_id, attempted_phone, ip_address, user_agent, outcome)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, phone, request.ip, request.headers['user-agent'] ?? null, outcome],
    )
    await client.query('COMMIT')
    return state?.locked_until ?? null
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

async function requireUser(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!pool) {
    reply.code(503).send({ error: '服务暂不可用' })
    return
  }

  const token = readCookie(request.headers.cookie, USER_COOKIE)
  if (!token) {
    reply.code(401).send({ error: '请先登录' })
    return
  }

  const result = await pool.query<{
    id: string
    phone: string
    referral_code: string
    membership_expires_at: Date | null
    status: string
    freeze_reason: string | null
    freeze_until: Date | null
  }>(
    `SELECT u.id, u.phone, u.referral_code, u.membership_expires_at, u.status, u.freeze_reason, u.freeze_until
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > now()
     LIMIT 1`,
    [hashSessionToken(token)],
  )

  const user = result.rows[0]
  if (!user) {
    reply.code(401).send({ error: '登录状态已失效，请重新登录' })
    return
  }
  if (user.status !== 'active') {
    reply.code(403).send({
      error: user.status === 'frozen' ? '账号已被冻结' : '该账号无法使用，可联系管理员解冻！',
      reason: user.freeze_reason,
      frozenUntil: user.freeze_until,
    })
    return
  }

  request.userAuth = {
    id: user.id,
    phone: user.phone.trim(),
    referralCode: user.referral_code,
    membershipExpiresAt: user.membership_expires_at,
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!pool) {
    reply.code(503).send({ error: '服务暂不可用' })
    return
  }

  const token = readCookie(request.headers.cookie, ADMIN_COOKIE)
  if (!token) {
    reply.code(401).send({ error: '请先登录后台' })
    return
  }

  const result = await pool.query<{ id: string; username: string; status: string }>(
    `SELECT a.id, a.username, a.status
     FROM admin_sessions s
     JOIN admin_accounts a ON a.id = s.admin_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > now()
     LIMIT 1`,
    [hashSessionToken(token)],
  )

  const admin = result.rows[0]
  if (!admin || admin.status !== 'active') {
    reply.code(401).send({ error: '后台登录状态已失效，请重新登录' })
    return
  }

  request.adminAuth = { id: admin.id, username: admin.username }
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post('/user/login', async (request, reply) => {
    if (!pool) return reply.code(503).send({ error: '服务暂不可用' })
    const parsed = userLoginSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: '手机号或密码格式不正确' })

    const { phone, password } = parsed.data
    const lookup = await pool.query<{
      id: string
      password_hash: string
      status: string
      freeze_reason: string | null
      freeze_until: Date | null
      locked_until: Date | null
    }>(
      'SELECT id, password_hash, status, freeze_reason, freeze_until, locked_until FROM users WHERE phone = $1',
      [phone],
    )
    const user = lookup.rows[0]
    if (!user) {
      await recordLoginFailure(null, phone, request)
      return reply.code(401).send({ error: '手机号或密码错误' })
    }

    if (user.locked_until && user.locked_until > new Date()) {
      await logLoginEvent(user.id, phone, request, 'blocked_locked')
      return reply.code(423).send({
        error: '登录失败次数过多，账号已锁定15分钟',
        lockedUntil: user.locked_until,
      })
    }

    if (!(await verifyPassword(password, user.password_hash))) {
      const lockedUntil = await recordLoginFailure(user.id, phone, request)
      if (lockedUntil && lockedUntil > new Date()) {
        return reply.code(423).send({
          error: '登录失败次数过多，账号已锁定15分钟',
          lockedUntil,
        })
      }
      return reply.code(401).send({ error: '手机号或密码错误' })
    }

    if (user.status !== 'active') {
      await logLoginEvent(user.id, phone, request, user.status)
      return reply.code(403).send({
        error: user.status === 'frozen' ? '账号已被冻结' : '该账号无法使用，可联系管理员解冻！',
        reason: user.freeze_reason,
        frozenUntil: user.freeze_until,
      })
    }

    const token = createSessionToken()
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const locked = await client.query<{ status: string }>(
        'SELECT status FROM users WHERE id = $1 FOR UPDATE',
        [user.id],
      )
      if (locked.rows[0]?.status !== 'active') {
        await client.query('ROLLBACK')
        return reply.code(403).send({ error: '账号当前不可登录' })
      }

      await client.query(
        `UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = $1`,
        [user.id],
      )
      // One active user session per account: the newest successful login wins.
      await client.query(
        'UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [user.id],
      )
      await client.query(
        `INSERT INTO user_sessions(user_id, token_hash, user_agent, ip_address, expires_at)
         VALUES ($1, $2, $3, $4, now() + interval '365 days')`,
        [user.id, hashSessionToken(token), request.headers['user-agent'] ?? null, request.ip],
      )
      await client.query(
        `INSERT INTO login_security_events(user_id, attempted_phone, ip_address, user_agent, outcome)
         VALUES ($1, $2, $3, $4, 'success')`,
        [user.id, phone, request.ip, request.headers['user-agent'] ?? null],
      )
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }

    writeCookie(reply, USER_COOKIE, token, USER_SESSION_TTL_SECONDS)
    return { success: true }
  })

  app.post('/admin/login', async (request, reply) => {
    if (!pool) return reply.code(503).send({ error: '服务暂不可用' })
    const parsed = adminLoginSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send({ error: '管理员账号或密码格式不正确' })

    const { username, password } = parsed.data
    const lookup = await pool.query<{ id: string; password_hash: string; status: string }>(
      'SELECT id, password_hash, status FROM admin_accounts WHERE username = $1',
      [username],
    )
    const admin = lookup.rows[0]
    if (!admin || !(await verifyPassword(password, admin.password_hash))) {
      return reply.code(401).send({ error: '管理员账号或密码错误' })
    }
    if (admin.status !== 'active') return reply.code(403).send({ error: '管理员账号当前不可用' })

    const token = createSessionToken()
    await pool.query(
      `INSERT INTO admin_sessions(admin_id, token_hash, user_agent, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, now() + interval '12 hours')`,
      [admin.id, hashSessionToken(token), request.headers['user-agent'] ?? null, request.ip],
    )

    writeCookie(reply, ADMIN_COOKIE, token, ADMIN_SESSION_TTL_SECONDS)
    return { success: true }
  })

  app.get('/user/me', { preHandler: requireUser }, async (request) => ({
    id: request.userAuth!.id,
    phone: request.userAuth!.phone,
    referralCode: request.userAuth!.referralCode,
    role: request.userAuth!.membershipExpiresAt && request.userAuth!.membershipExpiresAt > new Date()
      ? 'member'
      : 'user',
    membershipExpiresAt: request.userAuth!.membershipExpiresAt,
  }))

  app.get('/user/referrals', { preHandler: requireUser }, async (request) => {
    if (!pool) return { items: [], total: 0 }

    const result = await pool.query<{
      id: string
      phone: string
      created_at: Date
      total_count: number
    }>(
      `SELECT id, phone, created_at, count(*) OVER()::int AS total_count
       FROM users
       WHERE referred_by_user_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      [request.userAuth!.id],
    )

    return {
      items: result.rows.map((user) => ({
        id: user.id,
        maskedPhone: user.phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2'),
        registeredAt: user.created_at,
      })),
      total: result.rows[0]?.total_count ?? 0,
    }
  })

  app.get('/admin/me', { preHandler: requireAdmin }, async (request) => ({
    id: request.adminAuth!.id,
    username: request.adminAuth!.username,
    role: 'admin',
  }))

  app.post('/user/logout', async (request, reply) => {
    if (pool) {
      const token = readCookie(request.headers.cookie, USER_COOKIE)
      if (token) {
        await pool.query(
          'UPDATE user_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
          [hashSessionToken(token)],
        )
      }
    }
    clearCookie(reply, USER_COOKIE)
    return { success: true }
  })

  app.post('/admin/logout', async (request, reply) => {
    if (pool) {
      const token = readCookie(request.headers.cookie, ADMIN_COOKIE)
      if (token) {
        await pool.query(
          'UPDATE admin_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
          [hashSessionToken(token)],
        )
      }
    }
    clearCookie(reply, ADMIN_COOKIE)
    return { success: true }
  })
}
