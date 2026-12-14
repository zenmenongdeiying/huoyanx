<script setup lang="ts">
import { onLaunch } from '@dcloudio/uni-app'

onLaunch(() => {
  // 应用启动时只初始化跨页面基础状态，不在此处请求受保护数据。
})
</script>

<style>
page {
  min-height: 100%;
  background: #100e0b;
  color: #f3ead8;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
view, text, button, input, textarea {
  box-sizing: border-box;
}
</style>