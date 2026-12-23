// PUT /api/v1/business/profile — who the business is (docs/PLAN.md §2): about, voice, country,
// currency, rules, catalog adapter, search accounts. Every writer reads it.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { profileSchema } from '~~/layers/core/server/utils/businessProfile'
import { intakeService } from '../../../services/intake.service'

export default defineApiHandler(async (event) =>
  intakeService.setProfile(event.context.tenant, profileSchema.parse(await readBody(event))),
)
