import { describe, expect, it } from 'vitest'
import { gisLayerPreview, gisLayerPreviewPresentation, gisLegend, gisStyle } from './gisStyles'

describe('gisStyles', () => {
  it('renders batas-dusun as a dashed boundary outline distinct from batas-administrasi, persil-tanah, and dusun-demografi', () => {
    const dusunStyle = gisStyle('batas-dusun')
    const adminStyle = gisStyle('batas-administrasi')
    const persilStyle = gisStyle('persil-tanah')
    const demografiStyle = gisStyle('dusun-demografi')

    expect(dusunStyle.fillOpacity).toBe(0)
    expect(dusunStyle.dashArray).toBeTruthy()
    expect(dusunStyle.weight).toBeGreaterThan(adminStyle.weight ?? 0)
    expect(dusunStyle.color).not.toBe(adminStyle.color)
    expect(dusunStyle.color).not.toBe(persilStyle.color)
    expect(dusunStyle.color).not.toBe(demografiStyle.color)
    expect(demografiStyle.fillOpacity).toBeGreaterThan(0)

    expect(gisLegend('batas-dusun')).toEqual([{ label: 'Batas Dusun', color: dusunStyle.color, symbol: 'outline', dashed: true }])
    expect(gisLayerPreview('batas-dusun')).toEqual({
      kind: 'outline',
      colors: [dusunStyle.color],
      dashed: true,
    })
    expect(gisLayerPreviewPresentation('batas-dusun').className).toContain('border-dashed')
    expect(gisLayerPreviewPresentation('batas-dusun').style).toEqual({
      backgroundColor: 'transparent',
      borderColor: dusunStyle.color,
    })
  })
})
