import LocationDisplay from '@/components/maps/LocationDisplay.vue'
import { defineAsyncComponent, defineComponent, h, type PropType, type VNode } from 'vue'
import { StatusChip, type DisplayRendererRegistriesInput } from '@southneuhof/loom'

type ChipColor = 'primary' | 'secondary' | 'tertiary' | 'warning' | 'error' | 'info' | 'success' | 'neutral'
type ChipOption = {
  color?: ChipColor
  label?: string
  variant?: InstanceType<typeof StatusChip>['$props']['variant']
}

const chipRenderer = defineComponent({
  name: 'AppDisplayChipRenderer',
  props: {
    value: { type: null, default: undefined },
    options: {
      type: Object as PropType<Record<string, ChipOption>>,
      default: () => ({}),
    },
  },
  setup(props): () => VNode {
    return () => {
      const option = props.options[String(props.value)]
      return h(StatusChip, { color: option?.color ?? null, variant: option?.variant }, () => option?.label ?? String(props.value ?? '-'))
    }
  },
})

const imageRenderer = defineAsyncComponent({
  loader: () => import('./media').then((module) => module.imageRenderer),
  suspensible: false,
}) as unknown as (typeof import('./media'))['imageRenderer']

const fileRenderer = defineAsyncComponent({
  loader: () => import('./media').then((module) => module.fileRenderer),
  suspensible: false,
}) as unknown as (typeof import('./media'))['fileRenderer']

function itemText(item: unknown): string {
  if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') return String(item)
  if (item === null || item === undefined) return '-'
  return JSON.stringify(item) ?? String(item)
}

const arrayRenderer = defineComponent({
  name: 'AppDisplayArrayRenderer',
  props: { value: { type: null, default: undefined } },
  setup(props) {
    return () =>
      h(
        'ul',
        { class: 'list-disc ps-5' },
        (Array.isArray(props.value) ? props.value : [props.value]).filter(Boolean).map((item) => h('li', itemText(item)))
      )
  },
})

declare module '@southneuhof/loom/renderers' {
  interface DisplayRendererComponents {
    location: typeof LocationDisplay
    chip: typeof chipRenderer
    image: typeof imageRenderer
    file: typeof fileRenderer
    'array-clauses': typeof arrayRenderer
  }
}

export const appDisplayRenderers = {
  location: LocationDisplay,
  chip: chipRenderer,
  image: imageRenderer,
  file: fileRenderer,
  'array-clauses': arrayRenderer,
} satisfies DisplayRendererRegistriesInput
