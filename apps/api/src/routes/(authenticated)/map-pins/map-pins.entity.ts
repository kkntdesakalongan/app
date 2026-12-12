import { defineEntity } from '@southneuhof/sprindle/entity'
import { mapPins } from './map-pins.table'
import { mapPinsCreateSchema, mapPinsUpdateSchema, mapPinsSelectSchema } from './schema'

export const entity = defineEntity('map-pins', {
  table: mapPins,
  schemas: {
    create: mapPinsCreateSchema,
    update: mapPinsUpdateSchema,
    select: mapPinsSelectSchema,
  },
})
