import { describe, expect, it } from 'vitest'
import { gisDatasets } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'
import { collectGroupBulkToggleLayers, collectGroupLayers, filterGisCatalog, gisCatalogGroups, gisLayers, gisResolvedCatalog, resolvePresetActivation } from './gisCatalog'

describe('gisCatalog', () => {
  it('assigns every schema dataset layer to exactly one Drive group without orphans or duplicates', () => {
    const schemaLayerIds = gisDatasets.flatMap((dataset) => [...dataset.layers])
    const catalogLayerIds = gisResolvedCatalog.flatMap((group) => collectGroupLayers(group).map((layer) => layer.id))

    expect(gisCatalogGroups.map((group) => group.id)).toEqual(['batas-wilayah', 'bahaya', 'keterpaparan', 'kerentanan', 'jalur-evakuasi', 'tanah-musnah', 'progeo'])
    expect(catalogLayerIds).toHaveLength(schemaLayerIds.length)
    expect(new Set(catalogLayerIds).size).toBe(schemaLayerIds.length)
    expect(new Set(catalogLayerIds)).toEqual(new Set(schemaLayerIds))
    expect(gisLayers.map((layer) => layer.id)).toEqual(catalogLayerIds)
  })

  it('keeps raster intersections default-collapsed inside bahaya and excluded from bulk toggles', () => {
    const bahayaGroup = gisResolvedCatalog.find((group) => group.id === 'bahaya')
    expect(bahayaGroup).toBeDefined()
    expect(bahayaGroup?.subgroups.map((subgroup) => subgroup.id)).toEqual(['bahaya-interseksi'])

    const intersectionSubgroup = bahayaGroup!.subgroups[0]!
    expect(intersectionSubgroup.collapsible).toBe(true)
    expect(intersectionSubgroup.defaultExpanded).toBe(false)
    expect(intersectionSubgroup.layers.map((layer) => layer.id)).toEqual(['intersection-4', 'intersection-6', 'intersection-7', 'intersection-9', 'intersection-11', 'intersection-13'])
    expect(collectGroupBulkToggleLayers(bahayaGroup!).map((layer) => layer.id)).toEqual(['bahaya'])
  })

  it('places Batas Dusun in batas-wilayah backed by dusun-demografi independently from Demografi Dusun in progeo', () => {
    const batasWilayah = gisResolvedCatalog.find((group) => group.id === 'batas-wilayah')
    expect(batasWilayah?.layers.map((layer) => ({ id: layer.id, code: layer.code, label: layer.label }))).toEqual([
      { id: 'batas-administrasi', code: 'batas-administrasi', label: 'Batas Administrasi' },
      { id: 'batas-dusun', code: 'dusun-demografi', label: 'Batas Dusun' },
    ])
    expect(batasWilayah?.placeholders).toEqual([])
    const progeo = gisResolvedCatalog.find((group) => group.id === 'progeo')
    expect(progeo?.layers.some((layer) => layer.id === 'dusun-demografi' && layer.code === 'dusun-demografi')).toBe(true)

    const boundariesOnly = resolvePresetActivation({
      layers: ['batas-dusun'],
      availableCodes: ['dusun-demografi'],
    })
    expect(boundariesOnly.expandedGroups).toEqual(['batas-wilayah'])
    expect(boundariesOnly.layers.map((layer) => layer.id)).toEqual(['batas-dusun'])

    const demografiOnly = resolvePresetActivation({
      layers: ['dusun-demografi'],
      availableCodes: ['dusun-demografi'],
    })
    expect(demografiOnly.expandedGroups).toEqual(['progeo'])
    expect(demografiOnly.layers.map((layer) => layer.id)).toEqual(['dusun-demografi'])

    const keterpaparanAll = resolvePresetActivation({
      layers: ['keterpaparan'],
      availableCodes: ['keterpaparan'],
    })
    expect(keterpaparanAll.expandedGroups).toEqual(['keterpaparan'])
    expect(keterpaparanAll.layers.map((layer) => layer.id)).toEqual(['penggunaan-lahan', 'estimasi-penduduk'])
  })

  it('resolves Drive presets without enabling PMTiles rasters and supports explicit layer deep-links', () => {
    const bahayaPreset = resolvePresetActivation({
      preset: 'bahaya',
      availableCodes: ['bahaya', 'intersection-4', 'intersection-6'],
    })
    expect(bahayaPreset.expandedGroups).toEqual(['bahaya'])
    expect(bahayaPreset.expandedSubgroups).toEqual([])
    expect(bahayaPreset.layers.map((layer) => layer.id)).toEqual(['bahaya'])

    const explicitRaster = resolvePresetActivation({
      layers: ['intersection-4', 'dusun-demografi', 'missing-layer'],
      availableCodes: ['intersection-4'],
    })
    expect(explicitRaster.expandedGroups).toEqual(['bahaya', 'progeo'])
    expect(explicitRaster.expandedSubgroups).toEqual(['bahaya-interseksi'])
    expect(explicitRaster.layers.map((layer) => layer.id)).toEqual(['intersection-4'])

    const unknownPreset = resolvePresetActivation({
      preset: 'tidak-ada',
      availableCodes: ['bahaya'],
    })
    expect(unknownPreset).toEqual({ expandedGroups: [], expandedSubgroups: [], layers: [] })
  })

  it('filters groups, nested subgroups, placeholders, and layers by query', () => {
    const rasterMatches = filterGisCatalog('interseksi')
    expect(rasterMatches.map((group) => group.id)).toEqual(['bahaya'])
    expect(rasterMatches[0]!.layers).toEqual([])
    expect(rasterMatches[0]!.subgroups[0]!.layers).toHaveLength(6)

    const dusunMatches = filterGisCatalog('dusun')
    expect(dusunMatches.map((group) => group.id)).toEqual(['batas-wilayah', 'progeo'])
    expect(dusunMatches[0]!.layers.map((layer) => layer.id)).toEqual(['batas-dusun'])
    expect(dusunMatches[0]!.placeholders).toEqual([])
    expect(dusunMatches[1]!.layers).toHaveLength(4)

    const fruitMatches = filterGisCatalog('komoditas')
    expect(fruitMatches.map((group) => group.id)).toEqual(['progeo'])
    expect(fruitMatches[0]!.layers.map((layer) => layer.id)).toEqual(['dusun-komoditas'])

    expect(filterGisCatalog('tidak-mungkin-ada')).toEqual([])
  })
})
