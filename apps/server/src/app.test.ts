import assert from 'node:assert/strict'
import test from 'node:test'
import { buildApp } from './app.js'
import { pool } from './db/pool.js'
import { hashPassword } from './security/password.js'
import { generateReferralCode, isValidReferralCode } from './security/referral-code.js'
import { createUserAccount } from './users/create-user.js'

test('health endpoints and single-device user session rotation', async () => {
  const app = await buildApp()
  const phone = '19900000001'
  const lockoutPhone = '19900000002'
  const password = 'test-password-123'


  try {
    const live = await app.inject({ method: 'GET', url: '/health/live' })
    assert.equal(live.statusCode, 200)
    assert.deepEqual(live.json(), {
      status: 'ok',
      service: 'huoyan-api',
    })

    const ready = await app.inject({ method: 'GET', url: '/health/ready' })
    if (!pool) {
      assert.equal(ready.statusCode, 503)
      assert.equal(ready.json().status, 'not_ready')
      return
    }

    assert.equal(ready.statusCode, 200)
    assert.equal(ready.json().status, 'ready')

    const passwordHash = await hashPassword(password)
    const createTestUser = async (input: Parameters<typeof createUserAccount>[1]) => {
      const client = await pool.connect()
      try {
        return await createUserAccount(client, input)
      } finally {
        client.release()
      }
    }
    await pool.query(
      'DELETE FROM login_security_events WHERE attempted_phone IN ($1, $2, $3, $4)',
      [phone, lockoutPhone, '19900000003', '19900000004'],
    )
    await pool.query('DELETE FROM users WHERE phone IN ($1, $2, $3, $4)', [phone, lockoutPhone, '19900000003', '19900000004'])

    const firstUser = await createTestUser({ phone, passwordHash })
    const lockoutUser = await createTestUser({
      phone: lockoutPhone,
      passwordHash,
    })
    const referralCode = firstUser.referralCode
    const lockoutReferralCode = lockoutUser.referralCode
    assert.equal(isValidReferralCode(referralCode), true)
    assert.equal(isValidReferralCode(lockoutReferralCode), true)
    assert.notEqual(referralCode, lockoutReferralCode)

    const manualCodeUser = await createTestUser({
      phone: '19900000003',
      passwordHash,
      referralCode: 'B007',
    })
    assert.equal(manualCodeUser.referralCode, 'B007')

    await assert.rejects(
      async () => createTestUser({
        phone: '19900000004',
        passwordHash,
        referralCode: 'B007',
      }),
      /推荐码已被使用/,
    )
    await assert.rejects(
      async () => createTestUser({
        phone: '19900000004',
        passwordHash,
        referralCode: 'I123',
      }),
      /推荐码格式/,
    )


    const firstLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/user/login',
      payload: { phone, password },
    })
    assert.equal(firstLogin.statusCode, 200)
    const firstCookieHeader = firstLogin.headers['set-cookie']
    assert.ok(firstCookieHeader)
    const firstCookie = (Array.isArray(firstCookieHeader) ? firstCookieHeader[0] : firstCookieHeader).split(';')[0]

    const firstMe = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/user/me',
      headers: { cookie: firstCookie },
    })
    assert.equal(firstMe.statusCode, 200)
    assert.equal(firstMe.json().phone, phone)
    assert.equal(firstMe.json().referralCode, referralCode)
    assert.equal(isValidReferralCode(firstMe.json().referralCode), true)

    const secondLogin = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/user/login',
      payload: { phone, password },
    })
    assert.equal(secondLogin.statusCode, 200)
    const secondCookieHeader = secondLogin.headers['set-cookie']
    assert.ok(secondCookieHeader)
    const secondCookie = (Array.isArray(secondCookieHeader) ? secondCookieHeader[0] : secondCookieHeader).split(';')[0]

    const revokedSession = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/user/me',
      headers: { cookie: firstCookie },
    })
    assert.equal(revokedSession.statusCode, 401)

    const activeSession = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/user/me',
      headers: { cookie: secondCookie },
    })
    assert.equal(activeSession.statusCode, 200)

    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/user/logout',
      headers: { cookie: secondCookie },
    })
    assert.equal(logout.statusCode, 200)

    const loggedOut = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/user/me',
      headers: { cookie: secondCookie },
    })
    assert.equal(loggedOut.statusCode, 401)

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const failedLogin = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/user/login',
        payload: { phone: lockoutPhone, password: 'wrong-password' },
      })
      assert.equal(failedLogin.statusCode, attempt === 5 ? 423 : 401)
    }

    const blockedCorrectPassword = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/user/login',
      payload: { phone: lockoutPhone, password },
    })
    assert.equal(blockedCorrectPassword.statusCode, 423)

    await pool.query('DELETE FROM login_security_events WHERE attempted_phone IN ($1, $2)', [phone, lockoutPhone])
    await pool.query('DELETE FROM users WHERE phone IN ($1, $2, $3, $4)', [phone, lockoutPhone, '19900000003', '19900000004'])
  } finally {
    await app.close()
  }
})


test('referral codes use one unambiguous letter and three random digits', () => {
  for (let index = 0; index < 500; index += 1) {
    const code = generateReferralCode()
    assert.equal(isValidReferralCode(code), true)
    assert.equal(code.length, 4)
    assert.equal(/[IO]/.test(code), false)
  }

  assert.equal(isValidReferralCode('I123'), false)
  assert.equal(isValidReferralCode('O123'), false)
  assert.equal(isValidReferralCode('A12'), false)
  assert.equal(isValidReferralCode('A1234'), false)
})
