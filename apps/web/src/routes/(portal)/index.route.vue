<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { z } from 'zod/v4'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Card from '@southneuhof/loom/components/base/Card.vue'
import Chip from '@southneuhof/loom/components/base/Chip.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import { commodityPhotos } from '@/assets/commodities/photos'
import { gisLayers, type GisGroupId } from '@/components/maps/gisCatalog'
import type { EwsFilters } from '@/components/maps/ewsFilters'
import { useEwsStations } from '@/components/maps/useEwsStations'
import PortalCatalogSection, { type PublicGisRecordMeta } from '@/components/portal/PortalCatalogSection.vue'
import { getGroupLayerCounts, portalPresetCards, totalGisDatasetCount } from '@/components/portal/portalNavigation'
import { apiUrl, rpc } from '@/framework/rpc'

definePage({ name: 'home' })

const gisRecordSchema = z.object({
  code: z.string(),
  name: z.string(),
  layers: z.array(z.string()),
  filename: z.string().nullable().optional(),
  featureCount: z.number().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
  available: z.boolean(),
})

const pinItemSchema = z.object({ id: z.string() })

const route = useRoute()
const ewsFilters = ref<EwsFilters>({})
const { stations: ewsStations, state: ewsState, errorMessage: ewsError, retry: retryEws } = useEwsStations(ewsFilters)

const gisLoading = ref(true)
const gisReady = ref(false)
const gisError = ref('')
const gisRecords = ref<PublicGisRecordMeta[]>([])

const pinsLoading = ref(true)
const pinsReady = ref(false)
const pinsError = ref('')
const pinsCount = ref(0)

let activeController: AbortController | undefined

const availableCodes = computed(() => gisRecords.value.filter((record) => record.available).map((record) => record.code))
const recordsByCode = computed<Record<string, PublicGisRecordMeta>>(() => Object.fromEntries(gisRecords.value.map((record) => [record.code, record])))
const availableLayerCount = computed(() => {
  const codeSet = new Set(availableCodes.value)
  return gisLayers.filter((layer) => codeSet.has(layer.code)).length
})
const availableDatasetCount = computed(() => availableCodes.value.length)
const warningStationCount = computed(() => ewsStations.value.filter((station) => station.statusCode === 'warning').length)

const featuredCommodities = [
  { name: 'Durian', photo: commodityPhotos.durian! },
  { name: 'Alpukat', photo: commodityPhotos.alpukat! },
  { name: 'Rambutan', photo: commodityPhotos.rambutan! },
  { name: 'Mangga', photo: commodityPhotos.mangga! },
]

const citizenSteps = [
  {
    step: '01',
    title: 'Pilih Peta atau Cari Lokasi',
    description: 'Buka pilihan tema peta di beranda atau gunakan pencarian cepat untuk menuju dusun, fasilitas, atau pin lokasi.',
  },
  {
    step: '02',
    title: 'Pantau Lapisan & Sensor EWS',
    description: 'Kombinasikan lapisan bahaya, kerentanan, jalur evakuasi TES/TEA, dan radius 1 km stasiun EWS secara interaktif.',
  },
  {
    step: '03',
    title: 'Kirim Laporan Kejadian',
    description: 'Laporkan kejadian longsor, genangan, atau kondisi darurat disertai foto dan titik koordinat tanpa perlu akun.',
  },
]

function groupCounts(groupId: GisGroupId) {
  return getGroupLayerCounts(groupId, availableCodes.value)
}

async function fetchGisSummary(signal?: AbortSignal) {
  gisLoading.value = true
  gisError.value = ''
  try {
    const response = await fetch(new URL('public/gis-data', apiUrl), { signal })
    if (!response.ok) throw new Error('Daftar lapisan GIS tidak dapat dimuat.')
    const payload = z.object({ data: z.array(gisRecordSchema) }).parse(await response.json())
    gisRecords.value = payload.data
    gisReady.value = true
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    gisError.value = error instanceof Error ? error.message : 'Daftar lapisan GIS tidak dapat dimuat.'
  } finally {
    gisLoading.value = false
  }
}

async function fetchPinsSummary(signal?: AbortSignal) {
  pinsLoading.value = true
  pinsError.value = ''
  try {
    const response = await rpc.public['map-pins'].$get({}, { init: { signal } })
    if (!response.ok) throw new Error('Data pin peta tidak dapat dimuat.')
    const rows = z.array(pinItemSchema).parse(await response.json())
    pinsCount.value = rows.length
    pinsReady.value = true
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    pinsError.value = error instanceof Error ? error.message : 'Data pin peta tidak dapat dimuat.'
  } finally {
    pinsLoading.value = false
  }
}

function reloadPublicSummary() {
  activeController?.abort()
  activeController = new AbortController()
  void Promise.all([fetchGisSummary(activeController.signal), fetchPinsSummary(activeController.signal)])
}

async function scrollToHash(hash: string) {
  if (!hash.startsWith('#')) return
  await nextTick()
  const target = document.getElementById(hash.slice(1))
  if (!target) return
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
}

watch(
  () => route.hash,
  (hash) => {
    if (hash) void scrollToHash(hash)
  }
)

onMounted(() => {
  reloadPublicSummary()
  if (route.hash) void scrollToHash(route.hash)
})

onBeforeUnmount(() => {
  activeController?.abort()
})
</script>

<template>
  <div class="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
    <section aria-labelledby="portal-hero-heading" class="relative overflow-hidden rounded-3xl border border-outline-variant/80 bg-surface-container-low p-6 sm:p-8 lg:p-10">
      <div aria-hidden="true" class="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-primary/[0.06] blur-3xl" />
      <div aria-hidden="true" class="pointer-events-none absolute -bottom-24 left-1/3 size-64 rounded-full bg-tertiary/[0.08] blur-3xl" />

      <div class="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div class="flex flex-col items-start gap-4">
          <div class="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container px-3 py-1 text-xs font-medium text-on-surface-variant">
            <span aria-hidden="true" class="inline-flex text-primary"><Icon name="map-pin" size="sm" /></span>
            <span>Desa Kalongan · Kecamatan Ungaran Timur · Kabupaten Semarang</span>
          </div>

          <h1 id="portal-hero-heading" class="text-2xl font-bold tracking-tight text-on-surface sm:text-4xl">WebGIS Kebencanaan &amp; Potensi Desa Kalongan</h1>

          <p class="max-w-2xl text-sm leading-relaxed text-on-surface-variant sm:text-base">
            Portal peta interaktif Desa Kalongan untuk menelusuri zonasi bahaya longsor, jalur evakuasi TES/TEA, profil dusun (Progeo), pemantauan stasiun EWS, dan pelaporan kejadian warga.
          </p>

          <div class="flex flex-wrap items-center gap-3 pt-1">
            <RouterLink to="/map" custom v-slot="{ href, navigate }">
              <Button variant="filled" :href="href" class="h-11 px-6 text-sm font-semibold" @click="navigate">
                <template #icon>
                  <span aria-hidden="true"><Icon name="map-2" size="lg" /></span>
                </template>
                Buka Peta Interaktif
              </Button>
            </RouterLink>

            <RouterLink to="/create-report" custom v-slot="{ href, navigate }">
              <Button variant="outlined" :href="href" class="h-11 px-6 text-sm font-semibold" @click="navigate">
                <template #icon>
                  <span aria-hidden="true"><Icon name="alarm-warning" size="lg" /></span>
                </template>
                Buat Laporan Bencana
              </Button>
            </RouterLink>
          </div>
        </div>

        <Card variant="outlined" color="surfaceContainerLowest" class="gap-4 rounded-2xl p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Akses Cepat Wilayah</p>
              <p class="mt-1 text-base font-semibold text-on-surface">Peta Terpadu Desa Kalongan</p>
            </div>
            <Chip color="tertiary" variant="tonal" class="text-xs font-medium">-7.13528, 110.44667</Chip>
          </div>

          <div class="grid grid-cols-4 gap-2" aria-label="Galeri komoditas buah Progeo Desa Kalongan">
            <figure v-for="item in featuredCommodities" :key="item.name" class="overflow-hidden rounded-xl border border-outline-variant/60 bg-surface-container">
              <img :src="item.photo.url" :alt="`Komoditas ${item.name}`" class="aspect-[4/3] w-full object-cover" loading="lazy" />
              <figcaption class="truncate px-1.5 py-1 text-center text-[11px] font-medium text-on-surface-variant">{{ item.name }}</figcaption>
            </figure>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/60 pt-3 text-xs text-on-surface-variant">
            <span>Tematik kebencanaan, evakuasi &amp; profil dusun</span>
            <RouterLink :to="{ path: '/map', query: { preset: 'jalur-evakuasi' } }" custom v-slot="{ href, navigate }">
              <Button variant="text" :href="href" class="h-8 min-w-0 px-2 text-xs font-semibold" @click="navigate">
                Jalur Evakuasi
                <template #trailing-icon><Icon name="arrow-right" size="sm" /></template>
              </Button>
            </RouterLink>
          </div>
        </Card>
      </div>
    </section>

    <section aria-label="Ringkasan data langsung" class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Card variant="outlined" color="surfaceContainerLow" class="gap-2 p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-on-surface-variant">Katalog Layer GIS</span>
          <span class="inline-flex size-8 items-center justify-center rounded-lg bg-primary-container text-on-primary-container" aria-hidden="true">
            <Icon name="stack" size="base" />
          </span>
        </div>
        <p v-if="gisReady" class="text-lg font-bold tracking-tight text-on-surface tabular-nums">{{ availableLayerCount }} / {{ gisLayers.length }} Lapisan GIS Tersedia</p>
        <p v-else-if="gisLoading" class="text-sm font-medium text-on-surface-variant">Memuat katalog GIS…</p>
        <div v-else class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-error">{{ gisError || 'Gagal memuat katalog' }}</span>
          <Button type="button" variant="text" class="h-7 min-w-0 px-2 text-xs" @click="() => fetchGisSummary()">Coba lagi</Button>
        </div>
        <p class="text-xs text-on-surface-variant tabular-nums">
          <template v-if="gisReady">{{ availableDatasetCount }} / {{ totalGisDatasetCount }} dataset GIS terunggah</template>
          <template v-else>{{ totalGisDatasetCount }} dataset terdaftar pada sistem</template>
        </p>
      </Card>

      <Card variant="outlined" color="surfaceContainerLow" class="gap-2 p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-on-surface-variant">Stasiun EWS Terpantau</span>
          <span class="inline-flex size-8 items-center justify-center rounded-lg bg-info-container text-on-info-container" aria-hidden="true">
            <Icon name="sensor" size="base" />
          </span>
        </div>
        <p v-if="ewsState === 'ready'" class="text-lg font-bold tracking-tight text-on-surface tabular-nums">{{ ewsStations.length }} Stasiun EWS</p>
        <p v-else-if="ewsState === 'loading'" class="text-sm font-medium text-on-surface-variant">Menghubungkan EWS…</p>
        <div v-else class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-on-surface-variant">{{ ewsError || 'EWS tidak dapat dihubungi' }}</span>
          <Button type="button" variant="text" class="h-7 min-w-0 px-2 text-xs" @click="retryEws">Coba lagi</Button>
        </div>
        <p class="text-xs text-on-surface-variant">
          <template v-if="ewsState === 'ready'">
            {{ warningStationCount > 0 ? `${warningStationCount} stasiun status siaga` : 'Radius deteksi pantau 1 km' }}
          </template>
          <template v-else>Pemantauan banjir, longsor &amp; cuaca</template>
        </p>
      </Card>

      <Card variant="outlined" color="surfaceContainerLow" class="gap-2 p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-on-surface-variant">Pin Peta Publik</span>
          <span class="inline-flex size-8 items-center justify-center rounded-lg bg-tertiary-container text-on-tertiary-container" aria-hidden="true">
            <Icon name="map-pin" size="base" />
          </span>
        </div>
        <p v-if="pinsReady" class="text-lg font-bold tracking-tight text-on-surface tabular-nums">{{ pinsCount }} Titik Lokasi</p>
        <p v-else-if="pinsLoading" class="text-sm font-medium text-on-surface-variant">Memuat pin lokasi…</p>
        <div v-else class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-error">{{ pinsError || 'Gagal memuat pin' }}</span>
          <Button type="button" variant="text" class="h-7 min-w-0 px-2 text-xs" @click="() => fetchPinsSummary()">Coba lagi</Button>
        </div>
        <p class="text-xs text-on-surface-variant">Titik referensi dan fasilitas desa</p>
      </Card>

      <Card variant="outlined" color="surfaceContainerLow" class="gap-2 p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium text-on-surface-variant">Layanan Masyarakat</span>
          <span class="inline-flex size-8 items-center justify-center rounded-lg bg-success-container text-on-success-container" aria-hidden="true">
            <Icon name="global" size="base" />
          </span>
        </div>
        <div class="pt-0.5">
          <Chip color="success" variant="tonal" class="text-xs font-semibold">Akses Terbuka Publik</Chip>
        </div>
        <p class="text-xs text-on-surface-variant">Peta, katalog layer, dan pelaporan warga tersedia tanpa login</p>
      </Card>
    </section>

    <section aria-labelledby="pilihan-peta-heading" class="space-y-5">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="space-y-1">
          <h2 id="pilihan-peta-heading" class="text-xl font-bold tracking-tight text-on-surface sm:text-2xl">Pilihan Peta &amp; Layanan</h2>
          <p class="text-sm text-on-surface-variant">Pilih tema geospasial untuk langsung membuka peta dengan lapisan yang sesuai.</p>
        </div>
        <RouterLink to="/map" custom v-slot="{ href, navigate }">
          <Button variant="text" :href="href" class="h-9 px-3 text-sm" @click="navigate">
            Lihat Semua Lapisan
            <template #trailing-icon><Icon name="arrow-right" size="base" /></template>
          </Button>
        </RouterLink>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <RouterLink
          v-for="card in portalPresetCards"
          :key="card.groupId"
          :to="{ path: '/map', query: { preset: card.groupId } }"
          class="group block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <Card variant="outlined" color="surfaceContainerLow" class="h-full justify-between gap-4 p-5 transition-colors" :class="card.accentBorderClass">
            <div class="space-y-3">
              <div class="flex items-start justify-between gap-3">
                <span class="inline-flex size-11 shrink-0 items-center justify-center rounded-xl" :class="card.containerClass" aria-hidden="true">
                  <Icon :name="card.icon" size="2xl" />
                </span>

                <span
                  v-if="gisReady"
                  class="inline-flex items-center rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 text-xs font-medium text-on-surface-variant tabular-nums"
                >
                  {{ groupCounts(card.groupId).available }}/{{ groupCounts(card.groupId).total }} layer tersedia
                </span>
                <span v-else-if="gisLoading" class="inline-flex items-center rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 text-xs text-on-surface-variant">
                  Memuat…
                </span>
                <span v-else class="inline-flex items-center rounded-full border border-outline-variant bg-surface-container px-2.5 py-0.5 text-xs text-on-surface-variant">
                  {{ card.badge }}
                </span>
              </div>

              <div class="space-y-1.5">
                <h3 class="text-base font-semibold text-on-surface group-hover:text-primary">{{ card.title }}</h3>
                <p class="text-xs leading-relaxed text-on-surface-variant">{{ card.description }}</p>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/50 pt-3">
              <div class="flex flex-wrap gap-1.5">
                <span v-for="tag in card.highlights" :key="tag" class="rounded-md bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                  {{ tag }}
                </span>
              </div>
              <span class="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                Buka Peta
                <Icon name="arrow-right" size="sm" class="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </span>
            </div>
          </Card>
        </RouterLink>
      </div>

      <Card variant="outlined" color="primaryContainer" class="flex-col justify-between gap-4 border-primary/25 p-5 sm:flex-row sm:items-center sm:p-6">
        <div class="flex items-start gap-4">
          <span class="inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-error text-on-error" aria-hidden="true">
            <Icon name="alarm-warning" size="2xl" />
          </span>
          <div class="space-y-1">
            <h3 class="text-base font-bold text-on-primary-container sm:text-lg">Lapor Kejadian Bencana</h3>
            <p class="max-w-2xl text-xs leading-relaxed text-on-primary-container/90 sm:text-sm">
              Temukan kejadian longsor, pohon tumbang, atau kerusakan infrastruktur di Desa Kalongan? Kirimkan laporan cepat disertai foto dan titik koordinat lokasi.
            </p>
          </div>
        </div>
        <RouterLink to="/create-report" custom v-slot="{ href, navigate }">
          <Button variant="filled" :href="href" class="h-11 shrink-0 px-5 text-sm font-semibold" @click="navigate">
            <template #icon>
              <span aria-hidden="true"><Icon name="alarm-warning" size="base" /></span>
            </template>
            Buat Laporan Sekarang
          </Button>
        </RouterLink>
      </Card>
    </section>

    <PortalCatalogSection :available-codes="availableCodes" :records-by-code="recordsByCode" :loading="gisLoading" :ready="gisReady" :error="gisError" @retry="() => fetchGisSummary()" />

    <section id="tentang-kalongan" aria-labelledby="tentang-kalongan-heading" class="scroll-mt-20 grid grid-cols-1 gap-6 pb-8 lg:grid-cols-2">
      <Card variant="outlined" color="surfaceContainerLow" class="gap-4 p-6">
        <div class="flex items-center gap-2.5">
          <span class="inline-flex size-9 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container" aria-hidden="true">
            <Icon name="guide" size="lg" />
          </span>
          <h2 class="text-lg font-bold text-on-surface">Panduan Singkat Penggunaan WebGIS</h2>
        </div>

        <ol class="space-y-3.5">
          <li v-for="item in citizenSteps" :key="item.step" class="flex items-start gap-3">
            <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-on-primary tabular-nums">
              {{ item.step }}
            </span>
            <div class="space-y-0.5">
              <h3 class="text-sm font-semibold text-on-surface">{{ item.title }}</h3>
              <p class="text-xs leading-relaxed text-on-surface-variant">{{ item.description }}</p>
            </div>
          </li>
        </ol>
      </Card>

      <Card variant="outlined" color="surfaceContainerLow" class="gap-4 p-6">
        <div class="flex items-center gap-2.5">
          <span class="inline-flex size-9 items-center justify-center rounded-xl bg-tertiary-container text-on-tertiary-container" aria-hidden="true">
            <Icon name="information" size="lg" />
          </span>
          <h2 id="tentang-kalongan-heading" class="text-lg font-bold text-on-surface">Tentang &amp; Profil Desa Kalongan</h2>
        </div>

        <p class="text-sm leading-relaxed text-on-surface-variant">
          Kalongan WebGIS merupakan platform pemetaan kebencanaan dan profil wilayah Desa Kalongan yang dikembangkan bersama Pemerintah Desa Kalongan dan Tim KKN Universitas Diponegoro.
        </p>

        <dl class="grid grid-cols-1 gap-3 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-4 text-xs sm:grid-cols-2">
          <div>
            <dt class="font-medium text-on-surface-variant">Wilayah Administrasi</dt>
            <dd class="mt-0.5 font-semibold text-on-surface">Desa Kalongan, Kec. Ungaran Timur, Kab. Semarang</dd>
          </div>
          <div>
            <dt class="font-medium text-on-surface-variant">Koordinat Pusat Peta</dt>
            <dd class="mt-0.5 font-semibold text-on-surface tabular-nums">-7.13528, 110.44667</dd>
          </div>
          <div>
            <dt class="font-medium text-on-surface-variant">Cakupan Data GIS</dt>
            <dd class="mt-0.5 font-semibold text-on-surface">Bahaya, Keterpaparan, Kerentanan, Evakuasi, Tanah Musnah, Progeo</dd>
          </div>
          <div>
            <dt class="font-medium text-on-surface-variant">Pemantauan &amp; Partisipasi</dt>
            <dd class="mt-0.5 font-semibold text-on-surface">Stasiun EWS, Pin Lokasi Desa, dan Pelaporan Bencana Warga</dd>
          </div>
        </dl>
      </Card>
    </section>
  </div>
</template>
