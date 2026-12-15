<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { apiRequest } from '../../services/api'

interface RegistrationOptions {
  openRegistration: boolean
  referralCodeRequired: boolean
}

interface RegistrationChallenge {
  challengeId: string
  registrationCode: string
  question: string
  expiresInSeconds: number
  remainingToday: number
  nextRequestWaitSeconds: number | null
}

const phone = ref('')
const password = ref('')
const confirmPassword = ref('')
const registrationCode = ref('')
const arithmeticAnswer = ref('')
const arithmeticQuestion = ref('')
const challengeId = ref('')
const referralCode = ref('')
const referralCodeRequired = ref(false)
const openRegistration = ref(false)
const loadingOptions = ref(true)
const requestingCode = ref(false)
const submitting = ref(false)
const fillingCode = ref(false)
const remainingToday = ref(3)
const countdown = ref(0)
const errorMessage = ref('')
const successMessage = ref('')
let countdownTimer: ReturnType<typeof setInterval> | undefined
let autofillTimer: ReturnType<typeof setTimeout> | undefined

const phonePattern = /^(?!.*(\d)\1{7})1[3-9]\d{9}$/

async function loadOptions() {
  loadingOptions.value = true
  try {
    const options = await apiRequest<RegistrationOptions>('/api/v1/auth/user/registration-options')
    openRegistration.value = options.openRegistration
    referralCodeRequired.value = options.referralCodeRequired
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '暂时无法获取注册设置'
  } finally {
    loadingOptions.value = false
  }
}

function startCountdown(seconds: number) {
  if (countdownTimer) clearInterval(countdownTimer)
  countdown.value = seconds
  if (seconds <= 0) return
  countdownTimer = setInterval(() => {
    countdown.value = Math.max(0, countdown.value - 1)
    if (countdown.value === 0 && countdownTimer) {
      clearInterval(countdownTimer)
      countdownTimer = undefined
    }
  }, 1000)
}

function invalidateChallenge() {
  challengeId.value = ''
  registrationCode.value = ''
  arithmeticQuestion.value = ''
  arithmeticAnswer.value = ''
  successMessage.value = ''
}

async function requestChallenge() {
  errorMessage.value = ''
  successMessage.value = ''
  if (!phonePattern.test(phone.value)) {
    errorMessage.value = '请输入正确的中国大陆11位手机号'
    return
  }
  requestingCode.value = true
  try {
    const challenge = await apiRequest<RegistrationChallenge>(
      '/api/v1/auth/user/registration-challenge',
      { method: 'POST', data: { phone: phone.value } },
    )
    challengeId.value = challenge.challengeId
    arithmeticQuestion.value = challenge.question
    arithmeticAnswer.value = ''
    registrationCode.value = ''
    remainingToday.value = challenge.remainingToday
    fillingCode.value = true
    if (autofillTimer) clearTimeout(autofillTimer)
    autofillTimer = setTimeout(() => {
      registrationCode.value = challenge.registrationCode
      fillingCode.value = false
      autofillTimer = undefined
    }, 2000)
    if (challenge.nextRequestWaitSeconds) startCountdown(challenge.nextRequestWaitSeconds)
  } catch (error) {
    const retryAfter = error && typeof error === 'object' && 'retryAfter' in error
      ? Number(error.retryAfter)
      : 0
    if (retryAfter > 0) startCountdown(retryAfter)
    errorMessage.value = error instanceof Error ? error.message : '获取注册匹配码失败'
    if (errorMessage.value.includes('今日获取次数已用完')) remainingToday.value = 0
  } finally {
    requestingCode.value = false
  }
}

async function submitRegistration() {
  errorMessage.value = ''
  successMessage.value = ''
  if (!challengeId.value) {
    errorMessage.value = '请先获取注册匹配码'
    return
  }
  if (password.value !== confirmPassword.value) {
    errorMessage.value = '两次输入的密码不一致'
    return
  }
  if (!arithmeticAnswer.value.trim()) {
    errorMessage.value = '请先完成真人验证'
    return
  }
  submitting.value = true
  try {
    await apiRequest<{ success: boolean; referralCode: string }>(
      '/api/v1/auth/user/register',
      {
        method: 'POST',
        data: {
          phone: phone.value,
          password: password.value,
          confirmPassword: confirmPassword.value,
          challengeId: challengeId.value,
          registrationCode: registrationCode.value,
          arithmeticAnswer: arithmeticAnswer.value.trim(),
          ...(referralCodeRequired.value ? { referralCode: referralCode.value.trim() } : {}),
        },
      },
    )
    successMessage.value = '注册成功！账号已创建，请使用手机号和密码登录。'
    challengeId.value = ''
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '注册失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}

onLoad(() => {
  void loadOptions()
})

onBeforeUnmount(() => {
  if (countdownTimer) clearInterval(countdownTimer)
  if (autofillTimer) clearTimeout(autofillTimer)
})
</script>

<template>
  <view class="register-page">
    <view class="register-card">
      <text class="eyebrow">HUOYAN · X</text>
      <text class="title">创建账号</text>
      <text class="subtitle">洞察行情先机，一击命中标的</text>

      <view v-if="loadingOptions" class="notice">正在读取注册设置…</view>
      <view v-else-if="!openRegistration" class="notice">当前暂未开放注册，请稍后再来。</view>
      <template v-else>
        <view class="field">
          <text class="field-label">手机号码</text>
          <input v-model="phone" class="field-input" type="number" maxlength="11" placeholder="请输入中国大陆手机号" @input="invalidateChallenge" />
        </view>
        <view class="field">
          <text class="field-label">设置密码</text>
          <input v-model="password" class="field-input" password maxlength="20" placeholder="6–20位，不限数字或字母组合" />
        </view>
        <view class="field">
          <text class="field-label">确认密码</text>
          <input v-model="confirmPassword" class="field-input" password maxlength="20" placeholder="请再次输入密码" />
        </view>

        <view class="field">
          <text class="field-label">注册匹配码</text>
          <view class="code-row">
            <input v-model="registrationCode" class="field-input code-input" type="number" maxlength="4" placeholder="4位数字自动填写" />
            <button class="secondary-button" :disabled="requestingCode || countdown > 0 || remainingToday === 0" @click="requestChallenge">
              {{ requestingCode ? '正在生成…' : fillingCode ? '生成中…' : remainingToday === 0 ? '今日次数已用完' : countdown > 0 ? countdown + '秒后重试' : challengeId ? '重新获取' : '获取匹配码' }}
            </button>
          </view>
          <text class="helper">匹配码有效期5分钟；首次重新获取等待60秒，第二次等待120秒。</text>
        </view>

        <view v-if="challengeId" class="captcha-panel">
          <view class="captcha-copy">
            <text class="field-label">真人验证</text>
            <text class="captcha-question">{{ arithmeticQuestion }} = ?</text>
          </view>
          <input v-model="arithmeticAnswer" class="field-input answer-input" type="number" maxlength="2" placeholder="输入答案" />
        </view>

        <view v-if="referralCodeRequired" class="field">
          <text class="field-label">推荐码</text>
          <input v-model="referralCode" class="field-input" maxlength="33" placeholder="请输入正确的推荐码" />
        </view>

        <text v-if="errorMessage" class="message error">{{ errorMessage }}</text>
        <text v-if="successMessage" class="message success">{{ successMessage }}</text>

        <button class="submit-button" :disabled="submitting || !challengeId || fillingCode" @click="submitRegistration">
          {{ submitting ? '正在创建账号…' : '确认注册' }}
        </button>
      </template>
      <text class="footer-note">注册即代表你已阅读并同意相关服务条款与隐私政策。</text>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.register-page {
  min-height: 100vh;
  padding: 48rpx 30rpx calc(64rpx + env(safe-area-inset-bottom));
  background: radial-gradient(ellipse at 50% 0%, #302416 0%, #17120d 42%, #100e0b 100%);
}
.register-card {
  width: 100%;
  max-width: 680rpx;
  margin: 0 auto;
  padding: 48rpx 34rpx;
  border: 1px solid rgba(201, 164, 95, .42);
  background: linear-gradient(150deg, rgba(42, 32, 19, .98), rgba(19, 16, 12, .98));
  box-shadow: 0 22rpx 60rpx rgba(0, 0, 0, .42), inset 0 1px rgba(255, 230, 177, .12);
}
.eyebrow { display: block; color: #b89552; font-size: 20rpx; letter-spacing: 6rpx; text-align: center; }
.title { display: block; margin-top: 18rpx; color: #f0d69a; font-size: 48rpx; font-weight: 700; letter-spacing: 6rpx; text-align: center; }
.subtitle { display: block; margin: 14rpx 0 42rpx; color: #a99570; font-size: 21rpx; letter-spacing: 2rpx; text-align: center; }
.field { margin-bottom: 28rpx; }
.field-label { display: block; margin-bottom: 12rpx; color: #d6bd8b; font-size: 23rpx; }
.field-input { width: 100%; height: 88rpx; padding: 0 22rpx; border: 1px solid rgba(190, 151, 82, .35); border-radius: 8rpx; background: rgba(8, 8, 7, .62); color: #f4e6c8; font-size: 25rpx; }
.field-input::placeholder { color: #766b59; }
.code-row { display: flex; align-items: center; gap: 14rpx; }
.code-input { flex: 1; min-width: 0; }
.secondary-button { flex-shrink: 0; height: 88rpx; margin: 0; padding: 0 18rpx; border: 1px solid #987541; border-radius: 8rpx; background: linear-gradient(180deg, #49371f, #241b11); color: #e6c887; font-size: 21rpx; line-height: 88rpx; }
.secondary-button[disabled] { opacity: .48; }
.helper { display: block; margin-top: 10rpx; color: #91836b; font-size: 19rpx; line-height: 1.6; }
.captcha-panel { display: flex; align-items: center; justify-content: space-between; gap: 18rpx; margin-bottom: 28rpx; padding: 20rpx; border: 1px solid rgba(190, 151, 82, .3); background: rgba(9, 8, 7, .5); }
.captcha-copy { flex: 1; }
.captcha-question { display: block; margin-top: 8rpx; color: #f3d99e; font-size: 38rpx; font-weight: 700; letter-spacing: 4rpx; }
.answer-input { width: 170rpx; text-align: center; }
.notice { margin: 38rpx 0; padding: 28rpx; border: 1px solid rgba(190, 151, 82, .3); color: #d7c39c; font-size: 25rpx; line-height: 1.7; text-align: center; }
.message { display: block; margin: 12rpx 0 20rpx; font-size: 22rpx; line-height: 1.6; }
.error { color: #e39a83; }
.success { color: #a9c78d; }
.submit-button { height: 92rpx; margin-top: 10rpx; border: 1px solid #d0ad68; border-radius: 8rpx; background: linear-gradient(180deg, #d1ad6b, #8c672f); box-shadow: inset 0 1px rgba(255, 244, 214, .5), 0 8rpx 18rpx rgba(0, 0, 0, .28); color: #1b140a; font-size: 28rpx; font-weight: 700; letter-spacing: 6rpx; }
.submit-button[disabled] { opacity: .45; }
.footer-note { display: block; margin-top: 34rpx; color: #756b5a; font-size: 18rpx; line-height: 1.7; text-align: center; }
</style>
