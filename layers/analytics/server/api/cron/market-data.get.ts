// GET /api/cron/market-data?only=news|cbn|eia|wfp — the data pipeline: collect, check, store, explain, publish.
// Called by a scheduler with `Authorization: Bearer <CRON_SECRET>` (what Vercel Cron sends). Numbers change daily
// at most, news hourly, so the hourly call passes only=news. Safe to repeat: what we already hold is skipped.
import { createHash, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { logger } from '~~/layers/core/server/utils/logger'
import { COUNTRIES } from '~~/layers/sources/server/utils/dataCatalog'
import { COLLECTORS } from '~~/layers/sources/server/utils/readings'
import { fetchHeadlines } from '~~/layers/sources/server/utils/news'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

const digest = (s: string) => createHash('sha256').update(s).digest()
const query = z.object({ only: z.enum(['news', ...Object.keys(COLLECTORS)] as [string, ...string[]]).optional() })

export default defineApiHandler(async (event) => {
  const secret = process.env.CRON_SECRET
  if (!secret) throw createError({ statusCode: 503, statusMessage: 'CRON_SECRET is not set' })
  if (!timingSafeEqual(digest(getHeader(event, 'authorization') ?? ''), digest(`Bearer ${secret}`))) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized' })
  }
  const { only } = query.parse(getQuery(event))
  const requestId = event.context.requestId
  const report: Record<string, unknown> = {}
  await Promise.all([
    ...Object.keys(COLLECTORS).filter((id) => !only || only === id).map(async (id) => (report[id] = await marketDataService.collect(id, requestId))),
    ...Object.keys(COUNTRIES).filter(() => !only || only === 'news').map(async (country) => {
      const headlines = await fetchHeadlines(72, new Date(), country)
      report[`news.${country}`] = headlines.length ? await marketDataService.saveHeadlines(country, headlines) : { error: 'No paper answered' }
    }),
  ])
  for (const country of Object.keys(COUNTRIES)) report[`pulse.${country}`] = await pulseService.publish(country)
  logger.info('[market-data] pipeline ran', { report, requestId })
  return report
})
