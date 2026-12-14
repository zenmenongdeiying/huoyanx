<script setup lang="ts">
const modules = ['用户管理', '消息中心', '数据统计', '系统设置']
</script>

<template>
  <view class="admin-page">
    <text class="eyebrow">火眼·X 管理控制台</text>
    <text class="heading">后台管理</text>
    <text class="description">管理功能将随服务端模块逐步接入。</text>
    <view class="module-list">
      <view v-for="name in modules" :key="name" class="module-card">
        <text>{{ name }}</text>
        <text class="pending">待接入</text>
      </view>
    </view>
  </view>
</template>

<style lang="scss" scoped>
.admin-page { padding: 48rpx 32rpx; }
.eyebrow { color: #b89552; font-size: 22rpx; }
.heading { display: block; margin: 18rpx 0; color: #f0d69a; font-size: 48rpx; font-weight: 700; }
.description, .pending { color: #a69a84; font-size: 23rpx; }
.module-list { display: flex; flex-direction: column; gap: 20rpx; margin-top: 44rpx; }
.module-card { display: flex; justify-content: space-between; align-items: center; padding: 30rpx; border: 1px solid rgba(190, 151, 82, .38); border-radius: 12rpx; background: #1d1811; }
</style>