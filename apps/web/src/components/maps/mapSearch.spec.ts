import { nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import MapSearch from './MapSearch.vue'
import { buildMapSearchResults, type MapSearchResult } from './mapSearch'
import type { EwsStation } from './useEwsStations'

let wrapper: VueWrapper | undefined

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
})

const sampleStation: EwsStation = {
  type: 'landslide',
  name: 'EWS Kalongan Timur',
  latitude: -7.135,
  longitude: 110.447,
  statusCode: 'normal',
  sourceUpdatedAt: '2026-12-01T10:00:00Z',
  readings: {
    waterLevelMeters: null,
    rainfallMm: 12,
    groundMovementCm: 0.4,
    humidityPercent: 80,
    batteryVolts: 12.6,
    sensorBatteryVolts: 3.9,
    hornOhms: 8,
  },
}

describe('buildMapSearchResults', () => {
  it('searches across pins, EWS stations, active Progeo features, and GIS layers/groups', () => {
    const results = buildMapSearchResults({
      query: 'kalongan',
      pins: [
        {
          id: 'pin-1',
          name: 'Balai Desa Kalongan',
          description: 'Titik kumpul utama',
          latitude: -7.1352,
          longitude: 110.4466,
        },
      ],
      stations: [sampleStation],
      progeoFeatures: [
        {
          key: 'dusun-demografi:1:Kalongan',
          code: 'dusun-demografi',
          title: 'Dusun Kalongan',
          subtitle: 'Dusun · RW 01',
          searchText: 'Kalongan RW 01 dusun',
          lat: -7.136,
          lng: 110.445,
          isPolygon: true,
        },
      ],
      availableCodes: ['bahaya'],
      selectedLayerIds: [],
    })

    expect(results.map((entry) => entry.kind)).toEqual(['pin', 'ews', 'progeo'])

    const layerMatches = buildMapSearchResults({
      query: 'kerentanan',
      pins: [],
      stations: [],
      progeoFeatures: [],
      availableCodes: ['kerentanan-fisik'],
      selectedLayerIds: ['kerentanan-fisik'],
    })

    const fisik = layerMatches.find((entry) => entry.kind === 'layer' && entry.layerId === 'kerentanan-fisik')
    const lingkungan = layerMatches.find((entry) => entry.kind === 'layer' && entry.layerId === 'kerentanan-lingkungan')
    expect(fisik).toMatchObject({ disabled: false, active: true })
    expect(lingkungan).toMatchObject({ disabled: true, active: false })
  })
})

describe('MapSearch', () => {
  it('supports keyboard selection on desktop and emits selected result', async () => {
    const query = ref('')
    const sampleResults: MapSearchResult[] = [
      {
        id: 'pin:1',
        kind: 'pin',
        badge: 'Pin Lokasi',
        icon: 'map-pin',
        title: 'Posko Utama',
        subtitle: 'Balai Desa',
        pinId: '1',
        lat: -7.135,
        lng: 110.446,
        disabled: false,
      },
      {
        id: 'layer:bahaya',
        kind: 'layer',
        badge: 'Lapisan GIS',
        icon: 'stack',
        title: 'Bahaya',
        subtitle: 'Bahaya · Belum diunggah',
        layerId: 'bahaya',
        layerCode: 'bahaya',
        active: false,
        disabled: true,
      },
    ]

    const view = mount(MapSearch, {
      props: {
        query: query.value,
        'onUpdate:query': (value: string) => {
          query.value = value
        },
        results: sampleResults,
        mobile: false,
      },
    })
    wrapper = view

    const input = view.get('input[role="combobox"]')
    await input.setValue('Posko')
    await view.setProps({ query: 'Posko' })
    await nextTick()

    expect(view.findAll('[role="option"]')).toHaveLength(2)
    await input.trigger('keydown', { key: 'ArrowDown' })
    await input.trigger('keydown', { key: 'Enter' })

    expect(view.emitted('select')?.[0]).toEqual([sampleResults[0]])
  })

  it('starts collapsed on mobile, expands on tap, and collapses after Escape', async () => {
    const view = mount(MapSearch, {
      props: {
        query: '',
        results: [],
        mobile: true,
      },
    })
    wrapper = view

    expect(view.find('input[role="combobox"]').exists()).toBe(false)
    const trigger = view.findAll('button').find((button) => button.text().includes('Cari peta'))
    await trigger!.trigger('click')
    await nextTick()

    const input = view.get('input[role="combobox"]')
    await input.trigger('keydown', { key: 'Escape' })
    await nextTick()

    expect(view.find('input[role="combobox"]').exists()).toBe(false)
  })
})
