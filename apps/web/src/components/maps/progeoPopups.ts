import type { Feature } from 'geojson'
import { progeoDatasets, type ProgeoCode } from '@kalongan/gis'
import { commodityPhotos } from '@/assets/commodities/photos'

const labels: Readonly<Record<string, string>> = {
  Id: 'ID',
  KK: 'Kepala keluarga',
  RW: 'RW',
  PENDUDUK: 'Penduduk',
  KEPADATAN: 'Kepadatan',
  'PEN MISKIN': 'Penduduk miskin',
  BALITA: 'Balita',
  LANSIA: 'Lansia',
  DISABILITA: 'Penyandang disabilitas',
  'IBU HAMIL': 'Ibu hamil',
  'PEN LAKI': 'Penduduk laki-laki',
  'PEN WANITA': 'Penduduk perempuan',
  BUAH: 'Komoditas buah',
  PADI: 'Padi',
  JAGUNG: 'Jagung',
  SINGKONG: 'Singkong',
  KELAPA: 'Kelapa',
  KOPI: 'Kopi',
  KAPUK: 'Kapuk',
  KAKAO: 'Kakao',
  NO: 'No.',
  Dusun: 'Dusun',
  Northing: 'Lintang',
  Easting: 'Bujur',
  'Jam Operasional': 'Jam operasional',
  'Kategori UMKM': 'Kategori UMKM',
  'Sudah ada di Google Maps?': 'Sudah ada di Google Maps?',
  Kontak: 'Kontak',
  'Tingkat Aksesibilitas': 'Tingkat aksesibilitas',
}

export const cropFields = [
  { key: 'PADI', name: 'padi' },
  { key: 'JAGUNG', name: 'jagung' },
  { key: 'SINGKONG', name: 'singkong' },
  { key: 'KELAPA', name: 'kelapa' },
  { key: 'KOPI', name: 'kopi' },
  { key: 'KAPUK', name: 'kapuk' },
  { key: 'KAKAO', name: 'kakao' },
] as const

export interface CropCommodityItem {
  name: string
  amount?: string
}

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 6 })

export function formatAttribute(value: unknown) {
  if (typeof value === 'number') return number.format(value)
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  if (typeof value === 'string' && value !== '-') return value
  return 'Tidak tersedia'
}

export function fruitNames(value: unknown) {
  if (typeof value !== 'string') return []
  return [
    ...new Set(
      value
        .toLocaleLowerCase('id')
        .split(',')
        .map((fruit) => fruit.trim())
        .filter((fruit) => fruit && fruit !== '-')
    ),
  ]
}

export function parseTonValue(value: unknown) {
  if (typeof value !== 'string') return 0
  const trimmed = value.trim()
  if (!trimmed || trimmed === '-') return 0
  const match = trimmed.match(/^(\d+(?:[.,]\d+)?)/)
  if (!match) return 0
  const parsed = Number(match[1].replace(',', '.'))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

export function cropCommodities(properties?: Record<string, unknown> | null): CropCommodityItem[] {
  if (!properties) return []
  const items: CropCommodityItem[] = []
  for (const { key, name } of cropFields) {
    const raw = properties[key]
    if (typeof raw !== 'string') continue
    const amount = raw.trim()
    if (parseTonValue(amount) > 0) items.push({ name, amount })
  }
  return items
}

function addCommodityPhotos(content: HTMLElement, names: readonly string[]) {
  const unique = [...new Set(names)]
  const photos = unique.flatMap((item) => (commodityPhotos[item] ? [{ item, photo: commodityPhotos[item] }] : []))
  if (!photos.length) return

  const gallery = document.createElement('section')
  gallery.className = 'gis-popup-gallery'
  gallery.setAttribute('aria-label', 'Foto komoditas')
  for (const { item, photo } of photos) {
    const label = item.charAt(0).toUpperCase() + item.slice(1)
    const figure = document.createElement('figure')
    const source = document.createElement('a')
    source.href = photo.source
    source.target = '_blank'
    source.setAttribute('aria-label', `Sumber foto ${label}`)
    const image = document.createElement('img')
    image.src = photo.url
    image.alt = ''
    image.loading = 'lazy'
    image.className = 'aspect-[4/3] w-full rounded-lg object-cover'
    const caption = document.createElement('figcaption')
    caption.textContent = label
    source.append(image)
    figure.append(source, caption)
    gallery.append(figure)
  }
  content.append(gallery)
}

export function gisFeaturePopup(title: string, fields: [string, unknown][], commodities: readonly string[] = []) {
  const content = document.createElement('section')
  const heading = document.createElement('h2')
  heading.textContent = title
  heading.className = 'gis-popup-title'
  const body = document.createElement('div')
  body.className = 'gis-popup-body'
  const details = document.createElement('dl')
  for (const [label, value] of fields) {
    const row = document.createElement('div')
    row.className = typeof value === 'string' && value.length > 24 ? 'gis-popup-row gis-popup-row-stacked' : 'gis-popup-row'
    const term = document.createElement('dt')
    term.textContent = label
    const description = document.createElement('dd')
    description.textContent = formatAttribute(value)
    row.append(term, description)
    details.append(row)
  }
  content.append(heading)
  if (fields.length) {
    body.append(details)
    addCommodityPhotos(body, commodities)
    content.append(body)
  }
  return content
}

export function progeoFields(properties: Record<string, unknown>) {
  return Object.entries(labels)
    .filter(([field]) => field in properties)
    .map(([field, label]): [string, unknown] => [label, properties[field]])
}

export function progeoPopup(code: ProgeoCode | 'batas-dusun', feature: Feature, companions: readonly Feature[] = []) {
  const merged: Record<string, unknown> = {}
  for (const companion of companions) Object.assign(merged, companion.properties)
  Object.assign(merged, feature.properties)
  const properties: Record<string, unknown> = code === 'batas-dusun' ? { 'NAMA DUSUN': feature.properties?.['NAMA DUSUN'], RW: feature.properties?.RW } : merged
  const title = properties['NAMA DUSUN'] ?? properties.Nama ?? properties['Nama UMKM'] ?? progeoDatasets.find((dataset) => dataset.code === code)?.name ?? 'Batas Dusun'
  const commodities = [...fruitNames(properties.BUAH), ...cropCommodities(properties).map(({ name }) => name)]
  return gisFeaturePopup(String(title), progeoFields(properties), commodities)
}
