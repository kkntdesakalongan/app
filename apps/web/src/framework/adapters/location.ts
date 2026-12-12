import { z } from 'zod'

import type { LocationOperations } from '@southneuhof/loom'

export const locationOperations: LocationOperations = {
  async detail({ id }) {
    const [lat, lng] = z.tuple([z.number(), z.number()]).parse(JSON.parse(id))
    return { lat, lng }
  },

  async autocomplete({ input, signal, mapProvider }) {
    if (mapProvider !== 'openstreetmap') return []
    const key = import.meta.env.VITE_GEOAPIFY_API_KEY
    if (!key) return []
    const url = new URL('https://api.geoapify.com/v1/geocode/autocomplete')
    url.search = new URLSearchParams({ text: input, apiKey: key, format: 'json' }).toString()
    const response = await fetch(url, { signal })
    if (!response.ok) throw new Error('Location search failed.')
    const data = z
      .object({
        results: z.array(
          z.object({
            lat: z.number(),
            lon: z.number(),
            formatted: z.string(),
            address_line1: z.string().optional(),
            address_line2: z.string().optional(),
          })
        ),
      })
      .parse(await response.json())
    return data.results.map((item) => ({
      id: JSON.stringify([item.lat, item.lon]),
      primaryText: item.address_line1 ?? item.formatted,
      secondaryText: item.address_line2,
    }))
  },

  async mapConfig({ mapProvider }) {
    return { apiKey: mapProvider === 'openstreetmap' ? (import.meta.env.VITE_GEOAPIFY_API_KEY ?? '') : '' }
  },
}
