<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { apiRequest } from '../../services/api'

const navigation = ['火眼', '消息', '通知', '我的']
const openRegistration = ref(false)

onLoad(async () => {
  try {
    const options = await apiRequest<{ openRegistration: boolean }>('/api/v1/auth/user/registration-options')
    openRegistration.value = options.openRegistration
  } catch {
    openRegistration.value = false
  }
})
</script>

<template>
  <view class="page-shell">
    <view class="brand">
      <navigator v-if="openRegistration" class="register-link" url="/pages/register/index">注册账号</navigator>
      <text class="tagline">洞察行情先机，一击命中标的</text>
      <text class="brand-name">火眼·X</text>
      <text class="status">目标代码挖掘中</text>
    </view>

    <view class="panel">
      <text class="panel-title">重要提示</text>
      <text class="panel-copy">每个交易日只狙击1支股票，代码公布时会员用户实时可见，非会员用户15:00后公开可见，次日验证结果！</text>
    </view>

    <view class="panel">
      <text class="panel-title">当前最新公布</text>
      <text class="muted">正式接入服务端后，此处展示真实动态。</text>
    </view>

    <view class="bottom-nav">
      <view v-for="item in navigation" :key="item" class="nav-item">{{ item }}</view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.page-shell { width: 100%; min-height: 100vh; padding: 56rpx 28rpx 150rpx; }
.register-link { align-self: flex-end; padding: 12rpx 22rpx; border: 1px solid rgba(190, 151, 82, .5); color: #e7c987; font-size: 23rpx; letter-spacing: 2rpx; }
.brand { display: flex; flex-direction: column; align-items: center; padding: 48rpx 0 56rpx; }
.tagline, .status, .panel-title { color: #c5a66a; }
.tagline { font-size: 22rpx; letter-spacing: 3rpx; }
.brand-name { margin: 24rpx 0; color: #f0d69a; font-size: 68rpx; font-weight: 700; letter-spacing: 8rpx; }
.status { font-size: 24rpx; }
.panel { display: flex; flex-direction: column; gap: 16rpx; margin-bottom: 24rpx; padding: 30rpx; border: 1px solid rgba(190, 151, 82, .38); background: linear-gradient(145deg, #241d13, #15120e); border-radius: 16rpx; line-height: 1.7; }
.panel-title { font-size: 26rpx; font-weight: 600; }
.panel-copy, .muted { color: #d4c7ad; font-size: 25rpx; }
.muted { color: #a69a84; }
.bottom-nav { position: fixed; right: 0; bottom: 0; left: 0; display: flex; justify-content: space-around; padding: 20rpx 12rpx calc(20rpx + env(safe-area-inset-bottom)); border-top: 1px solid rgba(190, 151, 82, .3); background: rgba(16, 14, 11, .97); }
.nav-item { min-width: 20%; padding: 14rpx 8rpx; color: #e8d8b7; text-align: center; }
</style>