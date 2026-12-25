// POST /api/v1/observations?source=<id>&check=1 — a data partner sends its CSV (docs/DATA.md). `check=1` only
// reports what is wrong with it. The key's tenant must own the source. Numbers wait for our review.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { AppError } from '~~/layers/core/server/types/errors'
import { marketDataService } from '~~/layers/evidence/server/services/marketData.service'

const query = z.object({ source: z.string().min(1).max(60), check: z.enum(['0', '1']).default('0') })

export default defineApiHandler(async (event) => {
  const q = query.parse(getQuery(event))
  const csv = await readRawBody(event, 'utf8')
  if (!csv) throw new AppError('EMPTY', 'Send the CSV file as the request body')
  // Vercel itself refuses bodies over 4.5 MB.
  if (csv.length > 4_000_000) throw new AppError('TOO_BIG', 'Send at most 4 MB at a time, for example one month per file', 413)
  return marketDataService.submit(event.context.tenant, q.source, csv, q.check === '1')
})
