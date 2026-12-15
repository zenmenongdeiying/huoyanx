import type { PoolClient } from 'pg'
import {
  generateReferralCode,
  getReferralCodeDigitLength,
  isValidReferralCode,
} from '../security/referral-code.js'

interface CreateUserAccountInput {
  phone: string
  passwordHash: string
  referralCode?: string
  invitedByReferralCode?: string
}

interface CreatedUserAccount {
  id: string
  phone: string
  referralCode: string
  referredByUserId: string | null
}

const MAX_GENERATION_ATTEMPTS = 50
const REFERRAL_CODE_UNIQUE_CONSTRAINT = 'users_referral_code_uidx'

export async function createUserAccount(
  client: PoolClient,
  input: CreateUserAccountInput,
  options: { manageTransaction?: boolean } = {},
): Promise<CreatedUserAccount> {
  const manageTransaction = options.manageTransaction ?? true
  const customCode = input.referralCode?.trim().toUpperCase()
  const inviterCode = input.invitedByReferralCode?.trim().toUpperCase()

  if (customCode && !isValidReferralCode(customCode)) {
    throw new Error('推荐码格式必须为一个非 I/O 字母加至少三位数字')
  }
  if (inviterCode && !isValidReferralCode(inviterCode)) {
    throw new Error('推荐人的推荐码格式不正确')
  }

  if (manageTransaction) await client.query('BEGIN')
  try {
    // Serialize allocation so the 90% threshold is crossed exactly once.
    await client.query('SELECT pg_advisory_xact_lock(731205151)')

    const allocator = await client.query<{ digit_length: number }>(
      'SELECT digit_length FROM referral_code_allocator WHERE id = 1 FOR UPDATE',
    )
    const currentDigitLength = allocator.rows[0]?.digit_length ?? 3
    const usage = await client.query<{ used: number }>(
      `SELECT count(*)::int AS used
       FROM users
       WHERE length(referral_code) = $1
         AND referral_code ~ '^[A-HJ-NP-Z][0-9]+$'`,
      [currentDigitLength + 1],
    )
    const activeDigitLength = getReferralCodeDigitLength(
      usage.rows[0]?.used ?? 0,
      currentDigitLength,
    )

    if (activeDigitLength !== currentDigitLength) {
      await client.query(
        `UPDATE referral_code_allocator
         SET digit_length = $1, updated_at = now()
         WHERE id = 1`,
        [activeDigitLength],
      )
    }

    for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
      const ownCode = customCode ?? generateReferralCode(activeDigitLength)
      const result = inviterCode
        ? await client.query<{
            id: string
            phone: string
            referral_code: string
            referred_by_user_id: string | null
          }>(
            `INSERT INTO users(phone, password_hash, referral_code, referred_by_user_id)
             SELECT $1, $2, $3, inviter.id
             FROM users inviter
             WHERE inviter.referral_code = $4
             ON CONFLICT (referral_code) DO NOTHING
             RETURNING id, phone, referral_code, referred_by_user_id`,
            [input.phone, input.passwordHash, ownCode, inviterCode],
          )
        : await client.query<{
            id: string
            phone: string
            referral_code: string
            referred_by_user_id: string | null
          }>(
            `INSERT INTO users(phone, password_hash, referral_code)
             VALUES ($1, $2, $3)
             ON CONFLICT (referral_code) DO NOTHING
             RETURNING id, phone, referral_code, referred_by_user_id`,
            [input.phone, input.passwordHash, ownCode],
          )

      const user = result.rows[0]
      if (user) {
        if (manageTransaction) await client.query('COMMIT')
        return {
          id: user.id,
          phone: user.phone.trim(),
          referralCode: user.referral_code,
          referredByUserId: user.referred_by_user_id,
        }
      }

      if (inviterCode) {
        const inviter = await client.query(
          'SELECT 1 FROM users WHERE referral_code = $1',
          [inviterCode],
        )
        if (!inviter.rowCount) throw new Error('推荐码不存在，请检查后重新填写')
      }

      if (customCode) throw new Error('该推荐码已被使用')
    }

    throw new Error('暂时无法分配唯一推荐码，请稍后重试')
  } catch (error) {
    if (manageTransaction) await client.query('ROLLBACK')
    const databaseError = error as { code?: string; constraint?: string }
    if (databaseError.code === '23505' && databaseError.constraint !== REFERRAL_CODE_UNIQUE_CONSTRAINT) {
      throw new Error('手机号已注册或账号信息冲突')
    }
    throw error
  }
}
