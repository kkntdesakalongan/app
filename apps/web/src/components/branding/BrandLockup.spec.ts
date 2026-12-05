import { createMemoryHistory, createRouter } from 'vue-router'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import BrandLockup from './BrandLockup.vue'

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { template: '<div />' } },
      { path: '/map', name: 'map', component: { template: '<div />' } },
    ],
  })
}

describe('BrandLockup', () => {
  it('renders the three institutional emblems in order with the accessible title by default', () => {
    const wrapper = mount(BrandLockup, {
      props: { surface: 'map' },
    })

    const images = wrapper.findAll('img')
    expect(images.map((image) => image.attributes('alt'))).toEqual(['Logo Desa Kalongan', 'Logo Universitas Diponegoro', 'Logo KKN'])
    expect(wrapper.get('h1').text()).toBe('Kalongan WebGIS')
    expect(wrapper.find('a').exists()).toBe(false)
    wrapper.unmount()
  })

  it('omits the heading when showTitle is false', () => {
    const wrapper = mount(BrandLockup, {
      props: { surface: 'solid', showTitle: false },
    })

    expect(wrapper.findAll('img')).toHaveLength(3)
    expect(wrapper.find('h1').exists()).toBe(false)
    wrapper.unmount()
  })

  it('wraps the lockup in a router link when to is provided', async () => {
    const router = makeRouter()
    await router.push('/map')
    await router.isReady()

    const wrapper = mount(BrandLockup, {
      props: { to: '/' },
      global: { plugins: [router] },
    })

    const link = wrapper.get('a')
    expect(link.attributes('href')).toBe('/')
    expect(link.findAll('img')).toHaveLength(3)
    wrapper.unmount()
  })
})
