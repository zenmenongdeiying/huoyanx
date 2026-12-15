import assert from 'node:assert/strict'
import test from 'node:test'
import { createArithmeticChallenge, hashChallengeValue, isValidMainlandMobile } from './challenge.js'

test('arithmetic challenges always use results from zero through ten', () => {
  for (let index = 0; index < 2_000; index += 1) {
    const challenge = createArithmeticChallenge()
    const [left, operator, right] = challenge.question.split(' ')
    const a = Number(left)
    const b = Number(right)
    const expected = operator === '+' ? a + b : a - b
    assert.ok(a >= 0 && a <= 10)
    assert.ok(b >= 0 && b <= 10)
    assert.ok(expected >= 0 && expected <= 10)
    assert.equal(challenge.answer, String(expected))
  }
})

test('challenge answer hashes are scoped to a challenge and mainland phone validation is strict', () => {
  assert.notEqual(hashChallengeValue('id-1', '7'), hashChallengeValue('id-2', '7'))
  assert.equal(isValidMainlandMobile('13800138000'), true)
  assert.equal(isValidMainlandMobile('19900000001'), true)
  assert.equal(isValidMainlandMobile('12800138000'), false)
  assert.equal(isValidMainlandMobile('1380013800'), false)
  assert.equal(isValidMainlandMobile('13811111111'), false)
  assert.equal(isValidMainlandMobile('13812345678'), true)\n  assert.equal(isValidMainlandMobile('13811111111'), false)\n  assert.equal(isValidMainlandMobile('13812345678'), true)
})
