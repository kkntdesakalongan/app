import LocationDisplay from '@/components/maps/LocationDisplay.vue'
import { defineComponent, h, type PropType, type VNode } from 'vue'
import { FileComponent, ImagePreviewMulti, StatusChip, type AssetValue, type DisplayRendererRegistriesInput } from '@southneuhof/loom'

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

const imageRenderer = defineComponent({
  name: 'AppDisplayImageRenderer',
  props: { value: { type: null, default: undefined } },
  setup(props) {
    return () => {
      if (props.value === undefined || props.value === null || (Array.isArray(props.value) && props.value.length === 0)) return h('span', '-')
      const values = Array.isArray(props.value) ? props.value : [props.value]
      return h(ImagePreviewMulti, { assets: values as AssetValue[], disableControls: true })
    }
  },
})

const fileRenderer = defineComponent({
  name: 'AppDisplayFileRenderer',
  props: { value: { type: null, default: undefined } },
  setup(props) {
    return () => {
      if (props.value === undefined || props.value === null || (Array.isArray(props.value) && props.value.length === 0)) return h('span', '-')
      const files = Array.isArray(props.value) ? props.value : [props.value]
      return h(
        'div',
        { class: 'flex flex-col gap-1' },
        files.map((file, index) => h(FileComponent, { key: index, asset: file as AssetValue, style: 'link' }))
      )
    }
  },
})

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
