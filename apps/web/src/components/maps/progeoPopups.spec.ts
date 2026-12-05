import { describe, expect, it } from 'vitest'
import type { Feature } from 'geojson'
import { batasDusunPopup, progeoPopup } from './progeoPopups'

const demografiFeature: Feature = {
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
    Id: '1',
    'NAMA DUSUN': 'Dsn. Bandungan',
    RW: '02',
    KK: 120,
    PENDUDUK: 410,
    KEPADATAN: 52,
    'PEN MISKIN': 8,
    BALITA: 25,
    LANSIA: 34,
    DISABILITA: 2,
    'IBU HAMIL': 4,
    'PEN LAKI': 202,
    'PEN WANITA': 208,
  },
}

const komoditasFeature: Feature = {
  type: 'Feature',
  geometry: demografiFeature.geometry,
  properties: {
    Id: '1',
    'NAMA DUSUN': 'Dsn. Bandungan',
    BUAH: 'Durian, Alpukat',
  },
}

describe('progeoPopups', () => {
  it('renders a concise NAMA DUSUN and RW popup for batas-dusun without demographic tables', () => {
    const content = batasDusunPopup(demografiFeature)

    expect(content.querySelector('h2')?.textContent).toBe('Dsn. Bandungan')
    expect(content.textContent).toContain('RW')
    expect(content.textContent).toContain('02')
    expect(content.textContent).not.toContain('Kepala keluarga')
    expect(content.textContent).not.toContain('410')
  })

  it('escapes untrusted text inside batas-dusun popups via textContent', () => {
    const content = batasDusunPopup({
      ...demografiFeature,
      properties: { 'NAMA DUSUN': '<img src=x onerror=alert(1)>', RW: '<b>01</b>' },
    })

    expect(content.querySelector('img')).toBeNull()
    expect(content.querySelector('b')).toBeNull()
    expect(content.querySelector('h2')?.textContent).toBe('<img src=x onerror=alert(1)>')
  })

  it('preserves joined Progeo attributes when demografi and komoditas are paired', () => {
    const content = progeoPopup('dusun-demografi', demografiFeature, komoditasFeature)

    expect(content.querySelector('h2')?.textContent).toBe('Dsn. Bandungan')
    expect(content.textContent).toContain('Kepala keluarga')
    expect(content.textContent).toContain('410')
    expect(content.textContent).toContain('Durian, Alpukat')
  })
})
