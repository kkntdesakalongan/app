import { evacuationKinds, evacuationLayerLabels, gisAcceptedExtensions, gisColumnMappings, isGisTileDataset, type GisDatasetCode, type GisFeatureCollection } from '@kalongan/gis'
import { defineResource, type FormDraftSnapshot, type FormFieldContext } from '@southneuhof/loom'
import { toast } from 'vue-sonner'
import { z } from 'zod/v4'
import { resolveDefaultColumns, type GisConversionSelection, type GisInspection } from '@/components/maps/gisConversionCore'
import { gisLayers } from '@/components/maps/useGisLayers'
import { appDisplayPresets } from '@/configs/display-presets'
import { api } from '@/framework/api'
import { gisDataRoutes } from '@/framework/routeAccess'
import { uploadGisSource } from './gis-data.actions'

const recordSchema = api.recordSchema('/gis-data/detail/{id}')
const loadDetail = api.record('/gis-data/detail/{id}')
const optionalText = z.string().nullable().optional()

export const evacuationFieldKeys = {
  'longsor-tes': 'evacuationLongsorTes',
  'tes-tea': 'evacuationTesTea',
  tes: 'evacuationTes',
  tea: 'evacuationTea',
} as const

export const columnFieldKeys = ['col0', 'col1', 'col2', 'col3', 'col4', 'col5', 'col6', 'col7', 'col8', 'col9', 'col10', 'col11', 'col12'] as const

const uploadSchema = z.strictObject({
  source: z.file('Pilih berkas sumber.'),
  layer: optionalText,
  evacuationLongsorTes: optionalText,
  evacuationTesTea: optionalText,
  evacuationTes: optionalText,
  evacuationTea: optionalText,
  col0: optionalText,
  col1: optionalText,
  col2: optionalText,
  col3: optionalText,
  col4: optionalText,
  col5: optionalText,
  col6: optionalText,
  col7: optionalText,
  col8: optionalText,
  col9: optionalText,
  col10: optionalText,
  col11: optionalText,
  col12: optionalText,
})

export type GisUploadInput = z.input<typeof uploadSchema>
export type GisUploadOutput = z.output<typeof uploadSchema>

export interface GisUploadContext {
  code: GisDatasetCode
  inspectFile: (file: File, context: { signal: AbortSignal }) => Promise<File>
  getInspection: (file: File | null | undefined) => GisInspection | undefined
  buildCollection: (file: File, selection: GisConversionSelection) => Promise<GisFeatureCollection>
}

function orderedOptions(values: readonly string[], preferred?: string | null) {
  const ordered = preferred && values.includes(preferred) ? [preferred, ...values.filter((value) => value !== preferred)] : values
  return ordered.map((value) => ({ id: value, name: value }))
}

function activeLayerColumns(code: GisDatasetCode, draft: FormDraftSnapshot<GisUploadInput>, inspection: GisInspection) {
  const layers = inspection.layers
  if (layers.length === 0) return { columns: [] as string[], hasLayer: false, multiLayerEvacuation: false }
  if (code === 'jalur-evakuasi' && layers.length > 1) {
    const selected = evacuationKinds
      .map((kind) => draft[evacuationFieldKeys[kind]] ?? inspection.defaultEvacuationLayers?.[kind])
      .filter((name): name is string => typeof name === 'string' && name.length > 0)
    const matchedLayers = selected.length > 0 ? layers.filter((layer) => selected.includes(layer.name)) : layers
    return {
      columns: [...new Set(matchedLayers.flatMap((layer) => layer.columns))],
      hasLayer: selected.length === evacuationKinds.length,
      multiLayerEvacuation: true,
    }
  }
  const activeName = layers.length === 1 ? layers[0]?.name : (draft.layer ?? inspection.defaultLayer)
  const activeLayer = layers.find((layer) => layer.name === activeName)
  return {
    columns: activeLayer?.columns ?? [],
    hasLayer: Boolean(activeLayer),
    multiLayerEvacuation: false,
  }
}

export function extractGisSelection(code: GisDatasetCode, draft: Partial<Record<keyof GisUploadInput, unknown>>, inspection: GisInspection): GisConversionSelection {
  if (code === 'jalur-evakuasi' && inspection.layers.length > 1) {
    const evacuationLayers: Partial<Record<(typeof evacuationKinds)[number], string | null>> = {}
    for (const kind of evacuationKinds) {
      const value = draft[evacuationFieldKeys[kind]]
      evacuationLayers[kind] = typeof value === 'string' ? value : (inspection.defaultEvacuationLayers?.[kind] ?? null)
    }
    const unionColumns = [...new Set(inspection.layers.flatMap((layer) => layer.columns))]
    const defaults = resolveDefaultColumns(code, unionColumns, true)
    const columns: Record<string, string | null> = {}
    gisColumnMappings(code, true).forEach((field, index) => {
      const key = columnFieldKeys[index]
      const raw = key ? draft[key] : undefined
      columns[field.key] = raw === undefined ? (defaults[field.key] ?? null) : typeof raw === 'string' ? raw : null
    })
    return { evacuationLayers, columns }
  }

  const layer = inspection.layers.length === 1 ? inspection.layers[0]?.name : typeof draft.layer === 'string' ? draft.layer : (inspection.defaultLayer ?? null)
  const activeLayer = inspection.layers.find((entry) => entry.name === layer)
  const defaults = resolveDefaultColumns(code, activeLayer?.columns ?? [], false)
  const columns: Record<string, string | null> = {}
  gisColumnMappings(code, false).forEach((field, index) => {
    const key = columnFieldKeys[index]
    const raw = key ? draft[key] : undefined
    columns[field.key] = raw === undefined ? (defaults[field.key] ?? null) : typeof raw === 'string' ? raw : null
  })
  return { layer, columns }
}

type FieldScope = FormFieldContext<GisUploadInput, GisUploadContext>

function evacuationLayerField(kind: (typeof evacuationKinds)[number]) {
  return ({ draft, context }: FieldScope) => {
    const inspection = context.getInspection(draft.source)
    const multi = context.code === 'jalur-evakuasi' && Boolean(inspection && inspection.layers.length > 1)
    const names = inspection?.layers.map((layer) => layer.name) ?? []
    const preferred = inspection?.defaultEvacuationLayers?.[kind]
    return {
      renderer: 'select' as const,
      label: evacuationLayerLabels[kind],
      visible: multi,
      required: multi,
      span: 6,
      props: {
        data: orderedOptions(names, preferred),
        defaultToFirst: Boolean(preferred),
        clearable: false,
        placeholder: 'Pilih lapisan',
      },
    }
  }
}

function columnMappingField(index: number) {
  return ({ draft, context }: FieldScope) => {
    const inspection = context.getInspection(draft.source)
    if (!inspection || isGisTileDataset(context.code)) {
      return {
        renderer: 'select' as const,
        label: '',
        visible: false,
        required: false,
        span: 6,
        props: { data: [] as { id: string; name: string }[], clearable: true },
      }
    }
    const { columns, hasLayer, multiLayerEvacuation } = activeLayerColumns(context.code, draft, inspection)
    const mapping = gisColumnMappings(context.code, multiLayerEvacuation)[index]
    const visible = Boolean(mapping && hasLayer && columns.length > 0)
    const preferred = mapping ? resolveDefaultColumns(context.code, columns, multiLayerEvacuation)[mapping.key] : null
    return {
      renderer: 'select' as const,
      label: mapping?.label ?? '',
      visible,
      required: Boolean(visible && mapping?.required),
      span: 6,
      props: {
        data: orderedOptions(columns, preferred),
        defaultToFirst: Boolean(preferred),
        clearable: !mapping?.required,
        placeholder: 'Pilih kolom',
      },
    }
  }
}

export const resource = defineResource({
  key: 'gis-data',
  identity: (record: z.output<typeof recordSchema>) => record.code,
  fields: {
    name: { label: 'Dataset' },
    kind: { label: 'Tipe', display: { read: ({ kind }) => (kind === 'tiles' ? 'Ubin Peta' : 'Vektor') } },
    layers: {
      label: 'Lapisan',
      display: { read: ({ layers }) => layers.map((id) => gisLayers.find((layer) => layer.id === id)?.label ?? id).join(', ') },
    },
    available: { label: 'Status', display: { read: ({ available }) => (available ? 'Tersedia' : 'Belum diunggah') } },
    filename: { label: 'Berkas' },
    featureCount: { label: 'Jumlah fitur' },
    updatedAt: { label: 'Diubah pada', display: appDisplayPresets.updatedAt },
  },
  list: {
    ...gisDataRoutes.list,
    load: api.collection('/gis-data/list'),
    columns: ['name', 'kind', 'available', 'filename', 'updatedAt'],
  },
  detail: {
    ...gisDataRoutes.detail,
    load: loadDetail,
    fields: ['name', 'kind', 'layers', 'available', 'filename', 'featureCount', 'updatedAt'],
  },
  update: {
    ...gisDataRoutes.update,
    schema: uploadSchema,
    sections: [
      { title: '', fields: ['source'] },
      { title: 'Lapisan sumber', fields: ['layer', 'evacuationLongsorTes', 'evacuationTesTea', 'evacuationTes', 'evacuationTea'] },
      { title: 'Pemetaan kolom', fields: [...columnFieldKeys] },
    ],
    fields: {
      source: ({ context }: FieldScope) => ({
        renderer: 'file' as const,
        label: 'Berkas sumber',
        props: {
          mode: 'file' as const,
          accept: gisAcceptedExtensions(context.code),
          maxSize: 25,
          transform: context.inspectFile,
        },
      }),
      layer: ({ draft, context }: FieldScope) => {
        const inspection = context.getInspection(draft.source)
        const visible = context.code !== 'jalur-evakuasi' && Boolean(inspection && inspection.layers.length > 1)
        const names = inspection?.layers.map((layer) => layer.name) ?? []
        const preferred = inspection?.defaultLayer
        return {
          renderer: 'select' as const,
          label: 'Lapisan sumber',
          visible,
          required: visible,
          props: {
            data: orderedOptions(names, preferred),
            defaultToFirst: Boolean(preferred),
            clearable: false,
            placeholder: 'Pilih lapisan',
          },
        }
      },
      evacuationLongsorTes: evacuationLayerField('longsor-tes'),
      evacuationTesTea: evacuationLayerField('tes-tea'),
      evacuationTes: evacuationLayerField('tes'),
      evacuationTea: evacuationLayerField('tea'),
      col0: columnMappingField(0),
      col1: columnMappingField(1),
      col2: columnMappingField(2),
      col3: columnMappingField(3),
      col4: columnMappingField(4),
      col5: columnMappingField(5),
      col6: columnMappingField(6),
      col7: columnMappingField(7),
      col8: columnMappingField(8),
      col9: columnMappingField(9),
      col10: columnMappingField(10),
      col11: columnMappingField(11),
      col12: columnMappingField(12),
    },
    validators: [
      {
        triggers: ['submit'],
        validate: async ({ data, context }: { data: GisUploadOutput; context: GisUploadContext }) => {
          if (isGisTileDataset(context.code)) return
          const inspection = context.getInspection(data.source)
          if (!inspection) return { path: ['source'], message: 'Berkas sumber belum selesai diproses.' }
          const issues: { path: string[]; message: string }[] = []
          const selection = extractGisSelection(context.code, data, inspection)
          if (context.code === 'jalur-evakuasi' && inspection.layers.length > 1) {
            for (const kind of evacuationKinds) {
              if (!selection.evacuationLayers?.[kind]) {
                issues.push({ path: [evacuationFieldKeys[kind]], message: `Pilih ${evacuationLayerLabels[kind].toLowerCase()}.` })
              }
            }
          } else if (inspection.layers.length > 1 && !selection.layer) {
            issues.push({ path: ['layer'], message: 'Pilih lapisan sumber.' })
          }
          const multiLayerEvacuation = context.code === 'jalur-evakuasi' && inspection.layers.length > 1
          gisColumnMappings(context.code, multiLayerEvacuation).forEach((field, index) => {
            if (field.required && !selection.columns?.[field.key]) {
              const key = columnFieldKeys[index]
              if (key) issues.push({ path: [key], message: `Pilih kolom untuk ${field.label.toLowerCase()}.` })
            }
          })
          if (issues.length > 0) return issues
          try {
            await context.buildCollection(data.source, selection)
          } catch (error) {
            return { path: ['source'], message: error instanceof Error ? error.message : 'Konversi data GIS gagal.' }
          }
        },
      },
    ],
    load: loadDetail,
    toDraft: () => ({}),
    submit: async (values: GisUploadOutput, { id, context }: { id: string; context: GisUploadContext }) => {
      const code = context.code
      if (isGisTileDataset(code)) {
        const saved = await uploadGisSource(id, values.source)
        if (saved.cleanupWarning) toast.warning(saved.cleanupWarning)
        return saved
      }
      const inspection = context.getInspection(values.source)
      if (!inspection) throw new Error('Struktur berkas sumber tidak tersedia.')
      const selection = extractGisSelection(code, values, inspection)
      const converted = await context.buildCollection(values.source, selection)
      const saved = await uploadGisSource(id, values.source, converted)
      if (saved.cleanupWarning) toast.warning(saved.cleanupWarning)
      return saved
    },
  },
})
