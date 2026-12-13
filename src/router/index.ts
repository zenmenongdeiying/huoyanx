import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'client-home',
      component: () => import('../views/client/ClientHome.vue'),
    },
    {
      path: '/admin',
      name: 'admin-home',
      component: () => import('../views/admin/AdminHome.vue'),
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

export default router