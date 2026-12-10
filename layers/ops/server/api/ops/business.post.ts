// POST /api/ops/business — { tenant, name, model }: describe a business from the Connect page.
// Same validation as POST /api/v1/business; the list of never-counted ids is left as it is.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { businessSchema, intakeService } from '~~/layers/evidence/server/services/intake.service'

export default defineApiHandler(async (event) => {
  const body = await readBody(event)
  const tenant = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/, 'Use 2 to 40 lower-case letters, digits or dashes').parse(body?.tenant)
  return intakeService.setBusiness(tenant, businessSchema.omit({ excluded: true }).parse(body))
})
