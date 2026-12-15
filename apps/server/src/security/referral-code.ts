import { randomInt } from 'node:crypto'

const REFERRAL_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

export function generateReferralCode(): string {
  const letter = REFERRAL_LETTERS[randomInt(REFERRAL_LETTERS.length)]
  const digits = randomInt(1000).toString().padStart(3, '0')
  return `${letter}${digits}`
}

export function isValidReferralCode(value: string): boolean {
  return /^[A-HJ-NP-Z][0-9]{3}$/.test(value)
}
