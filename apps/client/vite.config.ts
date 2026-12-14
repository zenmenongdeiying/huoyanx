import { defineConfig } from 'vite'
import uniModule from '@dcloudio/vite-plugin-uni'

// The current DCloud package is exposed through a nested default export in
// Node's ESM loader; retain compatibility with a direct function export too.
const uniFactory =
  typeof uniModule === 'function'
    ? uniModule
    : (uniModule as unknown as { default: typeof uniModule }).default

export default defineConfig({
  plugins: [uniFactory()],
})
