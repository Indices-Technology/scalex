// GET /api/v1/stories/:topic?country=ng — a whole story page, words included ("inflation"). See docs/STORIES.md.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { storyService } from '~~/layers/analytics/server/services/story.service'

const query = z.object({ country: z.string().regex(/^[a-z]{2}$/, 'Send a country, like ng') })

export default defineApiHandler((event) => storyService.topic(query.parse(getQuery(event)).country, getRouterParam(event, 'topic')!))
