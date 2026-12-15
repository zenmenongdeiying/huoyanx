import { randomInt } from 'node:crypto'

const REFERRAL_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const REFERRAL_CODE_EXPANSION_THRESHOLD = 21_600

export function generateReferralCode(digitLength: 3 | 4 = 3): string {
  const letter = REFERRAL_LETTERS[randomInt(REFERRAL_LETTERS.length)]
  const digits = randomInt(10 ** digitLength).toString().padStart(digitLength, '0')
  return `${letter}${digits}`
}

export function isValidReferralCode(value: string): boolean {
  return /^[A-HJ-NP-Z][0-9]{3,4}$/.test(value)
}

export function getReferralCodeDigitLength(usedThreeDigitCodes: number): 3 | 4 {
  return usedThreeDigitCodes >= REFERRAL_CODE_EXPANSION_THRESHOLD ? 4 : 3
}
