import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { getDefaultAuthenticatedRouteLocation, resolvePostLoginRoute } from '../navigation'

beforeEach(() => setActivePinia(createPinia()))

describe('post-login navigation', () => {
  it('uses the public dashboard with an empty permission set', () => {
    expect(getDefaultAuthenticatedRouteLocation()).toEqual({ name: 'dashboard' })
  })

  it('restores an existing destination and falls back for invalid or login destinations', () => {
    const Page = { render: () => null }
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/settings/users', name: 'settings-users', component: Page },
        { path: '/auth/login', name: 'auth-login', component: Page },
        { path: '/', component: Page },
        { path: '/:pathMatch(.*)*', name: 'not-found', component: Page },
      ],
    })
    expect(resolvePostLoginRoute(router, '/settings/users')).toBe('/settings/users')
    expect(resolvePostLoginRoute(router, '/auth/login')).toEqual({ name: 'dashboard' })
    expect(resolvePostLoginRoute(router, '/')).toEqual({ name: 'dashboard' })
  })
})
