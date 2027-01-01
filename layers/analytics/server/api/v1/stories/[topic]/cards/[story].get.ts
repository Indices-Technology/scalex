// GET /api/v1/stories/:topic/cards/:story?country=ng&shape=post|link&site=example.com/prices&accent=D1452F
// One story as a PNG. `story` is its short name or its id; `site` and `accent` are the caller's own.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { storyService } from '~~/layers/analytics/server/services/story.service'

const query = z.object({
  country: z.string().regex(/^[a-z]{2}$/, 'Send a country, like ng'),
  shape: z.enum(['post', 'link']).default('post'),
  site: z.string().regex(/^[a-z0-9.-]+(\/[a-z0-9/-]*)?$/i, 'Send a web address, like example.com/prices').max(40).optional(),
  accent: z.string().regex(/^[0-9a-f]{6}$/i, 'Send a colour, like D1452F').transform((c) => `#${c}`).optional(),
})

export default defineApiHandler(async (event) => {
  const { country, ...look } = query.parse(getQuery(event))
  const png = await storyService.card(country, getRouterParam(event, 'topic')!, getRouterParam(event, 'story')!, look)
  setHeader(event, 'content-type', 'image/png')
  return png
})
