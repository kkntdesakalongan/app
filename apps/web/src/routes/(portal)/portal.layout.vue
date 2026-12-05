<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { breakpointsTailwind, useBreakpoints } from '@vueuse/core'
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import Button from '@southneuhof/loom/components/base/Button.vue'
import Icon from '@southneuhof/loom/components/base/Icon.vue'
import BrandLockup from '@/components/branding/BrandLockup.vue'
import PortalNavContent from '@/components/portal/PortalNavContent.vue'
import { resolvePortalPageContext } from '@/components/portal/portalNavigation'
import AppRouterView from '@/components/routing/AppRouterView.vue'
import { identityStatus, loadIdentity } from '@/framework/identity'
import { useColorPreference } from '@/stores/colorpreference'

const route = useRoute()
const colorPreference = useColorPreference()
const wide = useBreakpoints(breakpointsTailwind).greaterOrEqual('lg')
const desktopSidebarOpen = ref(true)
const mobileDrawerOpen = ref(false)
const mainRef = ref<HTMLElement>()

const isMapRoute = computed(() => route.path === '/map' || Boolean(route.meta.fullBleed))
const pageContext = computed(() => resolvePortalPageContext(route))
const accessAction = computed(() =>
  identityStatus.value === 'authenticated' ? ({ to: { name: 'dashboard' }, label: 'Admin', icon: 'admin' } as const) : ({ to: { name: 'auth-login' }, label: 'Masuk', icon: 'login-box' } as const)
)

function toggleDesktopSidebar() {
  desktopSidebarOpen.value = !desktopSidebarOpen.value
}

function closeMobileDrawer() {
  mobileDrawerOpen.value = false
}

async function handleDrawerAutoFocus(event: Event) {
  if (!wide.value) return
  event.preventDefault()
  await nextTick()
  const toggle = document.getElementById('portal-sidebar-toggle')
  if (toggle instanceof HTMLElement && toggle.offsetParent !== null) {
    toggle.focus({ preventScroll: true })
    return
  }
  mainRef.value?.focus({ preventScroll: true })
}

watch(
  () => route.fullPath,
  () => {
    mobileDrawerOpen.value = false
  }
)

watch(wide, (isWide) => {
  if (isWide) mobileDrawerOpen.value = false
})

onMounted(() => {
  void loadIdentity().catch(() => undefined)
})
</script>

<template>
  <DialogRoot v-model:open="mobileDrawerOpen">
    <div
      class="portal-shell flex w-full flex-col bg-surface-container-lowest text-on-surface"
      :class="isMapRoute ? 'h-[var(--app-content-height)] overflow-hidden' : 'min-h-[var(--app-content-height)]'"
    >
      <header
        class="portal-header z-[520] shrink-0 border-b border-outline-variant/80 px-3 backdrop-blur-md sm:px-5"
        :class="
          isMapRoute
            ? 'fixed inset-x-0 top-0 bg-surface-container-low/90 pt-[env(safe-area-inset-top,0px)] [@media(prefers-reduced-transparency:reduce)]:bg-surface-container-low lg:static lg:bg-surface-container-low/95 lg:pt-0'
            : 'sticky top-0 bg-surface-container-low/95 pt-[env(safe-area-inset-top,0px)] lg:pt-0'
        "
      >
        <div class="flex h-14 items-center justify-between gap-2 sm:gap-3">
          <div class="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
            <DialogTrigger as-child>
              <Button
                type="button"
                kind="icon"
                variant="standard"
                ariaLabel="Buka menu navigasi"
                class="h-9 w-9 min-w-9 text-on-surface lg:hidden"
                v-bind="{ id: 'portal-mobile-menu-trigger', 'aria-expanded': mobileDrawerOpen, 'aria-controls': 'portal-mobile-drawer' }"
              >
                <template #icon><Icon name="menu" /></template>
              </Button>
            </DialogTrigger>

            <Button
              type="button"
              kind="icon"
              variant="standard"
              :ariaLabel="desktopSidebarOpen ? 'Tutup sidebar navigasi' : 'Buka sidebar navigasi'"
              class="hidden h-9 w-9 min-w-9 text-on-surface lg:inline-flex"
              v-bind="{ id: 'portal-sidebar-toggle', 'aria-expanded': desktopSidebarOpen, 'aria-controls': 'portal-desktop-sidebar' }"
              @click="toggleDesktopSidebar"
            >
              <template #icon><Icon name="side-bar" /></template>
            </Button>

            <BrandLockup :compact="!wide" :to="{ path: '/' }" :title-tag="isMapRoute ? 'h1' : 'span'" />

            <span class="hidden items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container px-2.5 py-1 text-xs font-medium text-on-surface-variant xl:inline-flex">
              <span aria-hidden="true" class="size-1.5 rounded-full bg-primary" />
              <span class="max-w-52 truncate">{{ pageContext }}</span>
            </span>
          </div>

          <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              kind="icon"
              variant="standard"
              :ariaLabel="colorPreference.value === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'"
              class="h-9 w-9 min-w-9 text-on-surface-variant"
              @click="colorPreference.toggle()"
            >
              <template #icon><Icon :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" size="lg" /></template>
            </Button>

            <RouterLink :to="accessAction.to" custom v-slot="{ href, navigate }">
              <Button variant="tonal" :href="href" class="portal-access-button h-9 px-3 text-xs sm:h-10 sm:px-4 sm:text-sm" @click="navigate">
                <template #icon>
                  <span aria-hidden="true"><Icon :name="accessAction.icon" size="base" /></span>
                </template>
                <span class="portal-access-label">{{ accessAction.label }}</span>
              </Button>
            </RouterLink>

            <RouterLink to="/create-report" custom v-slot="{ href, navigate }">
              <Button variant="filled" :href="href" class="portal-report-button h-9 min-w-0 px-3 text-xs sm:h-10 sm:px-4 sm:text-sm" @click="navigate">
                <template #icon>
                  <span aria-hidden="true"><Icon name="alarm-warning" size="base" /></span>
                </template>
                Buat Laporan
              </Button>
            </RouterLink>
          </div>
        </div>
      </header>

      <div class="flex min-h-0 flex-1">
        <aside
          id="portal-desktop-sidebar"
          aria-label="Menu navigasi samping"
          :inert="!desktopSidebarOpen ? true : undefined"
          :aria-hidden="!desktopSidebarOpen ? 'true' : undefined"
          class="hidden shrink-0 overflow-hidden bg-surface-container-low transition-[width,opacity] duration-200 motion-reduce:transition-none lg:flex lg:flex-col"
          :class="[
            desktopSidebarOpen ? 'w-[256px] border-r border-outline-variant/80 opacity-100' : 'pointer-events-none w-0 border-r-0 opacity-0',
            isMapRoute ? 'h-full min-h-0' : 'sticky top-14 h-[calc(100dvh-3.5rem)]',
          ]"
        >
          <div class="flex h-full w-[256px] flex-col">
            <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
              <PortalNavContent />
            </div>
            <div class="shrink-0 border-t border-outline-variant/70 px-4 py-3 text-xs text-on-surface-variant">
              <p class="font-semibold text-on-surface">Desa Kalongan</p>
              <p class="mt-0.5 leading-relaxed">Kec. Ungaran Timur · Kab. Semarang</p>
            </div>
          </div>
        </aside>

        <main
          ref="mainRef"
          tabindex="-1"
          class="min-w-0 flex-1 outline-none"
          :class="isMapRoute ? 'portal-map-viewport public-map-viewport fixed inset-0 h-dvh w-full overflow-hidden lg:relative lg:inset-auto lg:h-full lg:w-auto' : 'bg-surface-container-lowest'"
        >
          <AppRouterView />
        </main>
      </div>
    </div>

    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-[640] bg-scrim/[45%] backdrop-blur-[1px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 motion-reduce:animate-none lg:hidden"
      />
      <DialogContent
        v-bind="{ id: 'portal-mobile-drawer' }"
        class="portal-drawer fixed inset-y-0 left-0 z-[650] flex h-[100svh] w-[min(20.5rem,85dvw)] flex-col border-r border-outline-variant bg-surface-container-low text-on-surface shadow-2xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left data-[state=open]:duration-200 data-[state=closed]:duration-150 motion-reduce:animate-none lg:hidden"
        @close-auto-focus="handleDrawerAutoFocus"
      >
        <div class="flex shrink-0 items-center justify-between gap-2 border-b border-outline-variant/80 px-4 py-3">
          <div class="flex min-w-0 items-center gap-2.5">
            <BrandLockup compact :show-title="false" />
            <div class="min-w-0">
              <DialogTitle class="truncate text-sm font-semibold text-on-surface">Kalongan WebGIS</DialogTitle>
              <DialogDescription class="truncate text-[11px] text-on-surface-variant">Portal Informasi Desa Kalongan</DialogDescription>
            </div>
          </div>
          <DialogClose as-child>
            <Button type="button" kind="icon" variant="standard" ariaLabel="Tutup menu navigasi" class="h-9 w-9 min-w-9 text-on-surface">
              <template #icon><Icon name="close" /></template>
            </Button>
          </DialogClose>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <PortalNavContent @navigate="closeMobileDrawer" />
        </div>

        <div class="flex shrink-0 flex-col gap-2 border-t border-outline-variant/80 p-3">
          <Button type="button" variant="outlined" class="h-10 w-full justify-between px-3 text-xs font-medium" @click="colorPreference.toggle()">
            <span>{{ colorPreference.value === 'dark' ? 'Mode Gelap Aktif' : 'Mode Terang Aktif' }}</span>
            <template #trailing-icon>
              <Icon :name="colorPreference.value === 'dark' ? 'sun' : 'moon'" size="base" />
            </template>
          </Button>
          <div class="grid grid-cols-2 gap-2">
            <RouterLink :to="accessAction.to" custom v-slot="{ href, navigate }">
              <Button
                variant="tonal"
                :href="href"
                class="h-10 w-full min-w-0 px-3 text-xs"
                @click="
                  (event: MouseEvent) => {
                    closeMobileDrawer()
                    navigate(event)
                  }
                "
              >
                <template #icon>
                  <span aria-hidden="true"><Icon :name="accessAction.icon" size="base" /></span>
                </template>
                {{ accessAction.label }}
              </Button>
            </RouterLink>
            <RouterLink to="/create-report" custom v-slot="{ href, navigate }">
              <Button
                variant="filled"
                :href="href"
                class="h-10 w-full min-w-0 px-3 text-xs"
                @click="
                  (event: MouseEvent) => {
                    closeMobileDrawer()
                    navigate(event)
                  }
                "
              >
                <template #icon>
                  <span aria-hidden="true"><Icon name="alarm-warning" size="base" /></span>
                </template>
                Lapor
              </Button>
            </RouterLink>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.portal-drawer {
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  padding-left: env(safe-area-inset-left, 0px);
}

@media (max-width: 440px) {
  .portal-access-button {
    width: 2.25rem;
    min-width: 2.25rem;
    gap: 0;
    padding-inline: 0;
  }
  .portal-access-label {
    @apply sr-only;
  }
}

@media (max-width: 379px) {
  .portal-report-button {
    gap: 0.25rem;
    padding-inline: 0.625rem;
    font-size: 0.75rem;
  }
}
</style>
