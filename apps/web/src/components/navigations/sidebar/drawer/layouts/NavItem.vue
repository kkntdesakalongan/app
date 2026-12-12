<script setup lang="ts">
import { titleCase } from '@southneuhof/utilities/string'
import { Icon } from '@southneuhof/loom'
import type { NavigationIcon, VisibleNavigationEntry } from '@/manifest'

type NavItemRoute = { title: string; icon: NavigationIcon | 'user' | 'arrow-left'; routes?: VisibleNavigationEntry[] }
const props = defineProps<{ active: boolean; route: NavItemRoute }>()

const hasNestedRoutes = (route: NavItemRoute) => {
  if (!route?.routes) return false
  return route.routes.filter((item) => !('separator' in item)).length > 1
}
</script>

<template>
  <button
    class="m3-state-layer flex w-full min-w-full flex-row items-center justify-between gap-4 rounded-full p-4"
    :class="props.active ? 'bg-secondary-container p-4 text-on-secondary-container' : 'text-on-surface'"
  >
    <div class="flex flex-row items-center gap-4">
      <Icon size="2xl" :name="props.route.icon || 'menu'" />
      <div class="text-left">{{ titleCase(props.route.title) }}</div>
    </div>
    <div v-if="hasNestedRoutes(props.route)">
      <Icon size="2xl" name="arrow-right" />
    </div>
  </button>
</template>
