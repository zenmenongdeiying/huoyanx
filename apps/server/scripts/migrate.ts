import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import pg from 'pg'
import { env } from '../src/config/env.js'

if (!env.DATABASE_URL) {
  throw new Error('DATABASE_URL must be configured before running migrations')
}

const { Client } = pg
const directory = join(dirname(fileURLToPath(import.meta.url)), '../../../infra/db/migrations')
const client = new Client({ connectionString: env.DATABASE_URL })

await client.connect()

try {
  await client.query('BEGIN')
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)
  await client.query('COMMIT')

  const files = (await readdir(directory))
    .filter((name) => /^\d+_[\w-]+\.sql$/.test(name))
    .sort()

  for (const filename of files) {
    const exists = await client.query(
      'SELECT 1 FROM schema_migrations WHERE filename = $1',
      [filename],
    )
    if (exists.rowCount) continue

    const sql = await readFile(join(directory, filename), 'utf8')
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query(
        'INSERT INTO schema_migrations(filename) VALUES ($1)',
        [filename],
      )
      await client.query('COMMIT')
      process.stdout.write(`Applied migration: ${filename}\n`)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    }
  }
} finally {
  await client.end()
}
