import { createRouter, createWebHistory } from 'vue-router'
import { routes } from 'vue-router/auto-routes'
import { createAuthGuard, createPermissionGuard } from './guards'
import { legacyViewRedirect, normalizeLegacyHashLocation } from './legacy-urls'

// Legacy hash URLs are rewritten before the router reads the location.
normalizeLegacyHashLocation()

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) {
      const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      return { el: to.hash, top: 72, behavior: reduced ? 'auto' : 'smooth' }
    }
    return { top: 0 }
  },
})

router.beforeEach((to) => legacyViewRedirect(to) ?? true)
router.beforeEach(createAuthGuard())
router.beforeResolve(createPermissionGuard())

export default router
