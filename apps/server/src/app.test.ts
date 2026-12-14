import assert from 'node:assert/strict'
import test from 'node:test'
import { buildApp } from './app.js'

test('health endpoints expose process and database readiness separately', async () => {
  const app = await buildApp()

  try {
    const live = await app.inject({ method: 'GET', url: '/health/live' })
    assert.equal(live.statusCode, 200)
    assert.deepEqual(live.json(), {
      status: 'ok',
      service: 'huoyan-api',
    })

    const ready = await app.inject({ method: 'GET', url: '/health/ready' })
    if (process.env.DATABASE_URL) {
      assert.equal(ready.statusCode, 200)
      assert.equal(ready.json().status, 'ready')
    } else {
      assert.equal(ready.statusCode, 503)
      assert.equal(ready.json().status, 'not_ready')
    }
  } finally {
    await app.close()
  }
})
