import { createHash, randomInt } from 'node:crypto'

export interface ArithmeticChallenge {
  question: string
  answer: string
}

export function createArithmeticChallenge(): ArithmeticChallenge {
  const addition = randomInt(2) === 0
  const first = randomInt(11)
  const second = addition ? randomInt(11 - first) : randomInt(first + 1)
  return addition
    ? { question: `${first} + ${second}`, answer: String(first + second) }
    : { question: `${first} - ${second}`, answer: String(first - second) }
}

export function hashChallengeValue(challengeId: string, value: string): string {
  return createHash('sha256').update(`${challengeId}:${value.trim()}`).digest('hex')
}

export function isValidMainlandMobile(phone: string): boolean {
  return /^(?!.*(\d)\1{7})1[3-9]\d{9}$/.test(phone)
}
