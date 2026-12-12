import { defineRoute } from '@southneuhof/sprindle'
import { z } from 'zod/v4'
import { getDb } from '../../../db'
import { mapPins } from '../../(authenticated)/map-pins/map-pins.table'
import { mapPinsSelectSchema } from '../../(authenticated)/map-pins/schema'

const pin = mapPinsSelectSchema.pick({ id: true, name: true, description: true, latitude: true, longitude: true })

export const GET = defineRoute({
  response: z.object({ data: z.array(pin) }),
  action: async () => ({
    data: await getDb().select({
      id: mapPins.id,
      name: mapPins.name,
      description: mapPins.description,
      latitude: mapPins.latitude,
      longitude: mapPins.longitude,
    }).from(mapPins),
  }),
})
