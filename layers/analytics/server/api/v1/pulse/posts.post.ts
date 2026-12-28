// POST /api/v1/pulse/posts — { country, posted }: the posts to make now, given what the caller already posted
// (last 30 days). The caller owns the account and the record; we only choose and word.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

const body = z.object({
  country: z.string().regex(/^[a-z]{2}$/, 'Send a country, like ng'),
  posted: z.array(z.object({
    id: z.string().max(200), kind: z.string().max(20), topic: z.string().max(40), title: z.string().max(500),
    seriesId: z.string().max(100).nullable(), direction: z.string().max(10).nullable(), postedAt: z.coerce.date(), skipped: z.boolean().optional(),
  })).max(500),
})

export default defineApiHandler(async (event) => {
  const { country, posted } = body.parse(await readBody(event))
  return pulseService.posts(country, posted)
})
