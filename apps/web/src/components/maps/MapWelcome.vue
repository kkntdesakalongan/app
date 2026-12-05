<script setup lang="ts">
import { DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { RouterLink } from 'vue-router'
import Button from '@southneuhof/loom/components/base/Button.vue'
import { useTemplateRef } from 'vue'
import logo from '@/assets/corporate/assets/app-logo.svg'

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ closed: [] }>()
const welcomeCopy = useTemplateRef<HTMLDivElement>('welcomeCopy')
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogPortal>
      <DialogOverlay class="map-welcome-scrim fixed inset-0 z-[1000] bg-black/[64%]" />
      <DialogContent
        class="map-welcome fixed inset-0 z-[1000] m-auto h-fit w-full max-w-xl overflow-y-auto text-center text-white outline-none"
        v-bind="{ 'aria-modal': 'true', lang: 'id' }"
        @open-auto-focus.prevent="welcomeCopy?.focus({ preventScroll: true })"
        @close-auto-focus.prevent="emit('closed')"
      >
        <img :src="logo" alt="" width="128" height="128" class="map-welcome-logo mx-auto brightness-0 invert" />
        <div ref="welcomeCopy" tabindex="-1" class="map-welcome-copy outline-none">
          <DialogTitle class="mb-2 mt-6 text-4xl font-semibold tracking-tight sm:text-5xl">Kalongan WebGIS</DialogTitle>
          <DialogDescription class="text-base leading-relaxed">Informasi wilayah dan risiko bencana di Desa Kalongan.</DialogDescription>
        </div>
        <div class="mt-6 flex flex-wrap justify-center gap-2">
          <RouterLink :to="{ name: 'create-report' }" custom v-slot="{ href, navigate }">
            <Button variant="tonal" :href="href" class="focus-visible:outline-white" @click="navigate">Buat Laporan</Button>
          </RouterLink>
          <DialogClose as-child>
            <Button type="button" class="border-white/40 focus-visible:outline-white">Lihat Peta</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.map-welcome {
  max-height: calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 2rem);
  padding: 1rem max(1rem, env(safe-area-inset-right)) 1rem max(1rem, env(safe-area-inset-left));
}

@media (prefers-reduced-motion: no-preference) {
  .map-welcome-scrim[data-state='open'],
  .map-welcome[data-state='open'] {
    animation: welcome-show 240ms ease-out both;
  }

  .map-welcome-scrim[data-state='closed'],
  .map-welcome[data-state='closed'] {
    animation: welcome-hide 180ms ease-in both;
  }

  .map-welcome[data-state='open'] .map-welcome-logo {
    animation: welcome-logo 340ms ease-out both;
  }

  .map-welcome[data-state='open'] .map-welcome-copy {
    animation: welcome-copy 280ms 70ms ease-out both;
  }

  .map-welcome[data-state='closed'] .map-welcome-logo {
    animation: welcome-logo 180ms ease-in reverse both;
  }

  .map-welcome[data-state='closed'] .map-welcome-copy {
    animation: welcome-copy 180ms ease-in reverse both;
  }
}

@keyframes welcome-show {
  from {
    opacity: 0;
  }
}

@keyframes welcome-hide {
  to {
    opacity: 0;
  }
}

@keyframes welcome-logo {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}

@keyframes welcome-copy {
  from {
    opacity: 0;
    transform: translateY(0.5rem);
  }
}
</style>
