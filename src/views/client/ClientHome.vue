<script setup lang="ts">
const navigation = ['火眼', '消息', '通知', '我的']
</script>

<template>
  <main class="client-shell">
    <header class="brand">
      <p class="eyebrow">洞察行情先机，一击命中标的</p>
      <h1>火眼<span>·</span>X</h1>
      <p class="status">目标代码挖掘中</p>
    </header>
    <section class="panel">
      <p class="section-label">重要提示</p>
      <p>每个交易日只狙击1支股票，代码公布时会员用户实时可见，非会员用户15:00后公开可见，次日验证结果！</p>
    </section>
    <section class="panel">
      <p class="section-label">当前最新公布</p>
      <p class="empty">正式数据服务接入后，将在此展示真实动态。</p>
    </section>
    <nav class="bottom-nav" aria-label="主导航">
      <button v-for="item in navigation" :key="item" type="button">{{ item }}</button>
    </nav>
  </main>
</template>

<style scoped>
.client-shell { width: min(100%, 520px); min-height: 100dvh; margin: 0 auto; padding: 34px 18px 100px; }
.brand { text-align: center; padding: 18px 0 28px; }
.eyebrow, .status, .section-label { color: var(--hx-gold); letter-spacing: .12em; }
.eyebrow { font-size: 11px; }
h1 { margin: 12px 0; color: var(--hx-gold-bright); font-size: 38px; letter-spacing: .14em; }
h1 span { padding: 0 3px; color: #fff0c6; }
.status { font-size: 13px; }
.panel { margin: 14px 0; padding: 18px; border: 1px solid var(--hx-border); border-radius: 12px; background: linear-gradient(145deg, #241d13, #15120e); line-height: 1.7; }
.section-label { margin: 0 0 8px; font-size: 13px; }
.empty { color: var(--hx-muted); font-size: 13px; }
.bottom-nav { position: fixed; right: 0; bottom: 0; left: 0; display: flex; justify-content: center; gap: 8px; padding: 12px 10px max(12px, env(safe-area-inset-bottom)); border-top: 1px solid var(--hx-border); background: rgba(16,14,11,.96); backdrop-filter: blur(12px); }
.bottom-nav button { width: min(22%, 112px); padding: 10px 4px; border: 1px solid var(--hx-border); border-radius: 9px; color: var(--hx-text); background: #201a12; }
</style>