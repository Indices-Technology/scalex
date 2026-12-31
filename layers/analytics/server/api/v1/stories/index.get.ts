// GET /api/v1/stories?country=ng — the topics that have a story page today.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { storyService } from '~~/layers/analytics/server/services/story.service'

const query = z.object({ country: z.string().regex(/^[a-z]{2}$/, 'Send a country, like ng') })

export default defineApiHandler(async (event) =>
  (await storyService.list(query.parse(getQuery(event)).country)).map(({ topic, name, heading, at }) => ({ topic, name, heading, at })),
)
