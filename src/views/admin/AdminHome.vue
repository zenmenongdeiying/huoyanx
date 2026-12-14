<template>
  <main class="admin-shell">
    <header>
      <p class="eyebrow">火眼·X 管理控制台</p>
      <h1>后台管理</h1>
      <p class="muted">管理模块将在认证与数据服务接入后逐项启用。</p>
    </header>
    <section class="module-list">
      <article v-for="item in ['用户管理', '消息中心', '数据统计', '系统设置']" :key="item">
        <span>{{ item }}</span>
        <small>待接入</small>
      </article>
    </section>
  </main>
</template>

<style scoped>
.admin-shell { width: min(100% - 32px, 720px); margin: 0 auto; padding: 36px 0; }
.eyebrow { color: var(--hx-gold); font-size: 12px; letter-spacing: .12em; }
h1 { color: var(--hx-gold-bright); }
.muted, small { color: var(--hx-muted); }
.module-list { display: grid; gap: 12px; margin-top: 28px; }
article { display: flex; justify-content: space-between; padding: 18px; border: 1px solid var(--hx-border); border-radius: 12px; background: var(--hx-panel); }
</style>