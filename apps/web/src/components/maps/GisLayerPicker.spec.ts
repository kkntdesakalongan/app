import { defineComponent, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import GisLayerPicker from './GisLayerPicker.vue'

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

function mountPicker(props?: { available?: string[]; selected?: string[]; loading?: boolean; loadingCodes?: string[]; error?: string }) {
  const view = mount(GisLayerPicker, {
    props: {
      available: props?.available ?? ['bahaya', 'intersection-4', 'keterpaparan', 'jalur-evakuasi'],
      selected: props?.selected ?? [],
      loading: props?.loading ?? false,
      loadingCodes: props?.loadingCodes ?? [],
      error: props?.error ?? '',
    },
  })
  wrapper = view
  return view
}

describe('GisLayerPicker', () => {
  it('renders all 7 Drive groups collapsed by default and excludes rasters from Bahaya bulk toggle', async () => {
    const view = mountPicker()

    expect(view.text()).toContain('Batas Wilayah (Peta Dasar)')
    expect(view.text()).toContain('Bahaya')
    expect(view.text()).toContain('Keterpaparan')
    expect(view.text()).toContain('Kerentanan')
    expect(view.text()).toContain('Jalur Evakuasi')
    expect(view.text()).toContain('Tanah Musnah')
    expect(view.text()).toContain('Progeo (Profil Dusun & Kesehatan)')
    expect(view.findAll('[role="checkbox"]')).toHaveLength(0)

    const activateBahaya = view.findAll('button').find((button) => /Aktifkan grup\s+Bahaya/.test(button.text()))
    expect(activateBahaya).toBeDefined()
    await activateBahaya!.trigger('click')

    expect(view.emitted('toggle-group')).toEqual([[[{ id: 'bahaya', code: 'bahaya' }], true]])
  })

  it('expands groups on click, toggles Batas Dusun independently via dusun-demografi, and keeps Skoring & Interseksi collapsed until opened', async () => {
    const view = mountPicker({ available: ['dusun-demografi'] })

    const batasButton = view.findAll('button').find((button) => button.text().includes('Batas Wilayah (Peta Dasar)'))
    await batasButton!.trigger('click')

    expect(view.text()).toContain('Batas Administrasi')
    expect(view.text()).toContain('Batas Dusun')
    expect(view.text()).toContain('Belum diunggah')
    expect(view.text()).not.toContain('Segera hadir (Tim Peta Dasar)')

    const batasDusunCheckbox = view.findAll('[role="checkbox"]').find((node) => node.text().includes('Batas Dusun'))
    expect(batasDusunCheckbox).toBeDefined()
    await batasDusunCheckbox!.trigger('click')
    expect(view.emitted('toggle')).toEqual([['batas-dusun', 'dusun-demografi']])

    const bahayaButton = view.findAll('button').find((button) => button.text().includes('Bahaya'))
    await bahayaButton!.trigger('click')

    expect(view.text()).toContain('Skoring & Interseksi (Raster)')
    expect(view.text()).not.toContain('Interseksi 4')

    const rasterTrigger = view.findAll('button').find((button) => button.text().includes('Skoring & Interseksi (Raster)'))
    await rasterTrigger!.trigger('click')

    expect(view.text()).toContain('Interseksi 4')
  })

  it('filters layers, auto-expands matches, and supports clearing all active layers', async () => {
    const view = mountPicker({ selected: ['bahaya', 'penggunaan-lahan'] })

    expect(view.text()).toContain('2 aktif')
    const clearButton = view.findAll('button').find((button) => button.text().includes('Bersihkan semua'))
    await clearButton!.trigger('click')
    expect(view.emitted('clear-all')).toHaveLength(1)

    const input = view.get('input[aria-label="Filter lapisan peta"]')
    await input.setValue('Interseksi 6')

    expect(view.text()).toContain('Interseksi 6')
    expect(view.text()).not.toContain('Posyandu')

    await input.setValue('lapisan-tidak-ada')
    expect(view.text()).toContain('Tidak ada lapisan yang cocok')

    const resetButton = view.findAll('button').find((button) => button.text().includes('Reset pencarian'))
    await resetButton!.trigger('click')
    expect((input.element as HTMLInputElement).value).toBe('')
  })

  it('syncs v-model expandedGroups when controlled by parent', async () => {
    const Host = defineComponent({
      components: { GisLayerPicker },
      setup() {
        const expandedGroups = ref<Record<string, boolean>>({ progeo: true })
        return { expandedGroups }
      },
      template: '<GisLayerPicker v-model:expanded-groups="expandedGroups" :available="[\'progeo\']" :selected="[]" :loading="false" :loading-codes="[]" error="" />',
    })
    const hostWrapper = mount(Host)
    wrapper = hostWrapper

    expect(hostWrapper.text()).toContain('Demografi Dusun')
    expect(hostWrapper.text()).toContain('Posyandu')
  })
})
