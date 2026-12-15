import type { PoolClient } from 'pg'
import { generateReferralCode, isValidReferralCode } from '../security/referral-code.js'

interface CreateUserAccountInput {
  phone: string
  passwordHash: string
  referralCode?: string
}

interface CreatedUserAccount {
  id: string
  phone: string
  referralCode: string
}

const REFERRAL_CODE_UNIQUE_INDEX = 'users_referral_code_uidx'
const MAX_GENERATION_ATTEMPTS = 20

export async function createUserAccount(
  client: PoolClient,
  input: CreateUserAccountInput,
): Promise<CreatedUserAccount> {
  const customCode = input.referralCode?.trim().toUpperCase()
  if (customCode && !isValidReferralCode(customCode)) {
    throw new Error('推荐码格式必须为一个非 I/O 字母加三位数字')
  }

  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt += 1) {
    const referralCode = customCode ?? generateReferralCode()
    try {
      const result = await client.query<{
        id: string
        phone: string
        referral_code: string
      }>(
        `INSERT INTO users(phone, password_hash, referral_code)
         VALUES ($1, $2, $3)
         RETURNING id, phone, referral_code`,
        [input.phone, input.passwordHash, referralCode],
      )
      const user = result.rows[0]
      if (!user) throw new Error('创建用户失败，请重试')
      return {
        id: user.id,
        phone: user.phone.trim(),
        referralCode: user.referral_code,
      }
    } catch (error) {
      const databaseError = error as { code?: string; constraint?: string }
      if (databaseError.code !== '23505' || databaseError.constraint !== REFERRAL_CODE_UNIQUE_INDEX) {
        if (customCode && databaseError.code === '23505') {
          throw new Error('该推荐码或手机号已被使用')
        }
        throw error
      }
      if (customCode) throw new Error('该推荐码已被使用')
    }
  }

  throw new Error('暂时无法分配唯一推荐码，请稍后重试')
}
