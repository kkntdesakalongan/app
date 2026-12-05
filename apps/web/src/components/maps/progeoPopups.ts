import type { Feature } from 'geojson'
import type { ProgeoCode } from '@southneuhof/api/src/routes/(authenticated)/gis-data/schema.ts'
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
  NO: 'No.',
  Dusun: 'Dusun',
  Northing: 'Lintang',
  Easting: 'Bujur',
}

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 6 })

function formatAttribute(value: unknown) {
  if (typeof value === 'number') return number.format(value)
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak'
  if (typeof value === 'string' && value !== '-') return value
  return 'Tidak tersedia'
}

function addFruitPhotos(content: HTMLElement, value: unknown) {
  if (typeof value !== 'string') return
  const fruits = [
    ...new Set(
      value
        .toLowerCase()
        .split(',')
        .map((fruit) => fruit.trim())
    ),
  ]
  const photos = fruits.flatMap((fruit) => (commodityPhotos[fruit] ? [{ fruit, photo: commodityPhotos[fruit] }] : []))
  if (!photos.length) return

  const gallery = document.createElement('section')
  gallery.className = 'mt-3 grid grid-cols-2 gap-2'
  gallery.setAttribute('aria-label', 'Foto komoditas buah')
  const credits = document.createElement('details')
  credits.className = 'mt-2 text-xs'
  const summary = document.createElement('summary')
  summary.textContent = 'Kredit foto'
  const creditList = document.createElement('ul')
  creditList.className = 'mt-1 space-y-1'
  for (const { fruit, photo } of photos) {
    const label = fruit.charAt(0).toUpperCase() + fruit.slice(1)
    const figure = document.createElement('figure')
    const image = document.createElement('img')
    image.src = photo.url
    image.alt = label
    image.loading = 'lazy'
    image.className = 'aspect-[4/3] w-full rounded object-cover'
    const caption = document.createElement('figcaption')
    caption.textContent = label
    figure.append(image, caption)
    gallery.append(figure)

    const item = document.createElement('li')
    const link = document.createElement('a')
    link.href = photo.source
    link.textContent = `${label} · ${photo.author}`
    item.append(link, ' · ')
    if (photo.licenseUrl) {
      const license = document.createElement('a')
      license.href = photo.licenseUrl
      license.textContent = photo.license
      item.append(license)
    } else {
      item.append(photo.license)
    }
    creditList.append(item)
  }
  credits.append(summary, creditList)
  content.append(gallery, credits)
}

export function batasDusunPopup(feature: Feature) {
  const properties = feature.properties ?? {}
  const content = document.createElement('section')
  const heading = document.createElement('h2')
  heading.textContent = String(properties['NAMA DUSUN'] ?? 'Batas Dusun')
  heading.className = 'font-semibold'
  content.append(heading)
  if ('RW' in properties && properties.RW !== null && properties.RW !== undefined) {
    const details = document.createElement('dl')
    details.className = 'mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-3 gap-y-1'
    const term = document.createElement('dt')
    term.className = 'font-medium'
    term.textContent = 'RW'
    const description = document.createElement('dd')
    description.textContent = formatAttribute(properties.RW)
    details.append(term, description)
    content.append(details)
  }
  return content
}

export function progeoPopup(code: ProgeoCode, feature: Feature, companion?: Feature) {
  const properties = { ...companion?.properties, ...feature.properties }
  const content = document.createElement('section')
  const heading = document.createElement('h2')
  heading.textContent = String(properties['NAMA DUSUN'] ?? properties.Nama ?? code)
  heading.className = 'font-semibold'
  const details = document.createElement('dl')
  details.className = 'mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-3 gap-y-1'
  for (const [field, label] of Object.entries(labels)) {
    if (!(field in properties)) continue
    const term = document.createElement('dt')
    term.className = 'font-medium'
    term.textContent = label
    const description = document.createElement('dd')
    description.textContent = formatAttribute(properties[field])
    details.append(term, description)
  }
  content.append(heading, details)
  addFruitPhotos(content, properties.BUAH)
  return content
}
