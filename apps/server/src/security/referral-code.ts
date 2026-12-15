import { randomInt } from 'node:crypto'

const REFERRAL_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const INITIAL_REFERRAL_CODE_DIGITS = 3

export function generateReferralCode(digitLength = INITIAL_REFERRAL_CODE_DIGITS): string {
  if (!Number.isInteger(digitLength) || digitLength < INITIAL_REFERRAL_CODE_DIGITS || digitLength > 32) {
    throw new RangeError('Referral code digit length must be between 3 and 32')
  }

  const letter = REFERRAL_LETTERS[randomInt(REFERRAL_LETTERS.length)]
  const digits = Array.from({ length: digitLength }, () => randomInt(10)).join('')
  return `${letter}${digits}`
}

export function isValidReferralCode(value: string): boolean {
  return /^[A-HJ-NP-Z][0-9]{3,32}$/.test(value)
}

export function getReferralCodeDigitLength(
  usedCodesAtCurrentLength: number,
  currentDigitLength = INITIAL_REFERRAL_CODE_DIGITS,
): number {
  const capacity = 24n * (10n ** BigInt(currentDigitLength))
  const expansionThreshold = (capacity * 9n) / 10n
  return BigInt(usedCodesAtCurrentLength) >= expansionThreshold
    ? currentDigitLength + 1
    : currentDigitLength
}
