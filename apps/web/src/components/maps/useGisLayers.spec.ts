import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useGisLayers } from './useGisLayers'

const validPolygonGeoJson = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [110.44, -7.13],
            [110.45, -7.13],
            [110.45, -7.14],
            [110.44, -7.14],
            [110.44, -7.13],
          ],
        ],
      },
      properties: {
        hazardClass: 'SEDANG',
        landUse: 'Pemukiman',
        estimatedPopulation: 100,
      },
    },
  ],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function mountGisHook() {
  let state!: ReturnType<typeof useGisLayers>
  const Harness = defineComponent({
    setup() {
      state = useGisLayers()
      return () => null
    },
  })
  const wrapper = mount(Harness)
  return { wrapper, state }
}

describe('useGisLayers', () => {
  it('deduplicates shared dataset fetches in setLayersActive and clears all selections', async () => {
    const fetchMock = vi.fn(async (input: URL | RequestInfo) => {
      const href = String(input)
      if (href.endsWith('/public/gis-data')) {
        return new Response(
          JSON.stringify({
            data: [
              { code: 'keterpaparan', name: 'Keterpaparan', layers: ['penggunaan-lahan', 'estimasi-penduduk'], available: true },
              { code: 'bahaya', name: 'Bahaya', layers: ['bahaya'], available: true },
            ],
          }),
          { status: 200 }
        )
      }
      return new Response(JSON.stringify(validPolygonGeoJson), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { wrapper, state } = mountGisHook()
    await flushPromises()

    expect(state.ready.value).toBe(true)
    expect(state.available.value).toEqual(['keterpaparan', 'bahaya'])

    await state.setLayersActive(
      [
        { id: 'penggunaan-lahan', code: 'keterpaparan' },
        { id: 'estimasi-penduduk', code: 'keterpaparan' },
      ],
      true
    )

    expect(state.selected.value).toEqual(['penggunaan-lahan', 'estimasi-penduduk'])
    const datasetFetches = fetchMock.mock.calls.filter(([url]) => String(url).includes('/public/gis-data/'))
    expect(datasetFetches).toHaveLength(1)

    state.clearAll()
    expect(state.selected.value).toEqual([])
    wrapper.unmount()
  })

  it('rolls back only failed dataset codes during batch activation', async () => {
    const fetchMock = vi.fn(async (input: URL | RequestInfo) => {
      const href = String(input)
      if (href.endsWith('/public/gis-data')) {
        return new Response(
          JSON.stringify({
            data: [
              { code: 'bahaya', name: 'Bahaya', layers: ['bahaya'], available: true },
              { code: 'area-longsor', name: 'Area Longsor', layers: ['area-longsor'], available: true },
            ],
          }),
          { status: 200 }
        )
      }
      if (href.endsWith('/public/gis-data/area-longsor')) {
        return new Response('failed', { status: 500 })
      }
      return new Response(JSON.stringify(validPolygonGeoJson), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const { wrapper, state } = mountGisHook()
    await flushPromises()

    await state.setLayersActive(
      [
        { id: 'bahaya', code: 'bahaya' },
        { id: 'area-longsor', code: 'area-longsor' },
      ],
      true
    )

    expect(state.selected.value).toEqual(['bahaya'])
    expect(state.error.value).toBeTruthy()
    wrapper.unmount()
  })
})
