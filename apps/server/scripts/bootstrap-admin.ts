import { hashPassword } from '../src/security/password.js'
import { env } from '../src/config/env.js'
import pg from 'pg'

const username = process.env.BOOTSTRAP_ADMIN_USERNAME
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD

if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required')
if (!username || !password || password.length < 12) {
  throw new Error('Set BOOTSTRAP_ADMIN_USERNAME and a BOOTSTRAP_ADMIN_PASSWORD of at least 12 characters')
}

const client = new pg.Client({ connectionString: env.DATABASE_URL })
await client.connect()

try {
  const existing = await client.query('SELECT id FROM admin_accounts WHERE username = $1', [username])
  if (existing.rowCount) {
    process.stdout.write('Admin account already exists; no changes made.\n')
  } else {
    const passwordHash = await hashPassword(password)
    await client.query(
      'INSERT INTO admin_accounts(username, password_hash) VALUES ($1, $2)',
      [username, passwordHash],
    )
    process.stdout.write(`Created admin account: ${username}\n`)
  }
} finally {
  await client.end()
}
