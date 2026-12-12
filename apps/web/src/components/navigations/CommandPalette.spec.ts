import { defineComponent, nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { visibleNavigation } from '@/manifest'
import { permissions } from '@/stores/permissions'
import CommandPalette from './CommandPalette.vue'

const IconStub = defineComponent({ name: 'Icon', template: '<span aria-hidden="true" />' })
const RouteStub = defineComponent({ render: () => null })

let wrapper: VueWrapper<InstanceType<typeof CommandPalette>>

afterEach(() => wrapper?.unmount())

async function mountPalette() {
  const pinia = createPinia()
  const store = permissions(pinia)
  store.build(['list-users'])
  const routes = visibleNavigation(store.can).flatMap(({ routes }) => routes.flatMap((entry) => ('separator' in entry ? [] : [{ path: `/${entry.name}`, name: entry.name, component: RouteStub }])))
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: RouteStub }, ...routes] })
  await router.push('/')
  wrapper = mount(CommandPalette, {
    attachTo: document.body,
    global: {
      plugins: [pinia, router],
      stubs: {
        Teleport: true,
        Icon: IconStub,
      },
    },
  })
  return { view: wrapper, router }
}

describe('CommandPalette', () => {
  it('selects a route with the keyboard and closes the palette', async () => {
    const { view, router } = await mountPalette()

    await view.get('[data-command-palette-trigger]').trigger('click')
    const input = view.get('[data-command-palette-input]')
    await input.setValue('Pengguna')
    const usersIndex = view.findAll('[role="option"]').findIndex((option) => option.attributes('id') === 'command-palette-option-settings-users')
    for (let index = 0; index < usersIndex; index++) await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'Enter' })

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('settings-users'))
    await vi.waitFor(() => expect(view.find('[data-command-palette-input]').exists()).toBe(false))
  })

  it('opens from Control+K', async () => {
    const { view } = await mountPalette()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))
    await nextTick()

    expect(view.find('[data-command-palette-input]').exists()).toBe(true)
  })
})
