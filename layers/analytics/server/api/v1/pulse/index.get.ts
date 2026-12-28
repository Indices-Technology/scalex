// GET /api/v1/pulse?place=ng/borno — the live market pulse: what moved, what it tends to mean, and business
// headlines, each with its source. Without `place`, the country in the caller's business profile.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { prisma } from '~~/layers/core/server/utils/db'
import { readProfile } from '~~/layers/core/server/utils/businessProfile'
import { AppError } from '~~/layers/core/server/types/errors'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

const query = z.object({ place: z.string().regex(/^[a-z]{2}(\/[a-z0-9-]+)?$/, 'Send a country or a state, like ng or ng/borno').optional() })

export default defineApiHandler(async (event) => {
  const asked = query.parse(getQuery(event)).place
  const row = asked ? null : await prisma.business.findUnique({ where: { tenant: event.context.tenant }, select: { profile: true } })
  const place = asked ?? readProfile(row?.profile)?.country?.toLowerCase()
  if (!place) throw new AppError('NO_COUNTRY', 'Send ?place= or set the country in the business profile', 400, 'place')
  return { place, items: await pulseService.live(place) }
})
