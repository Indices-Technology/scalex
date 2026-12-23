// PUT /api/v1/stores/:ref — { name, model, profile? }: a market creates or updates one store's workspace
// (docs/PLAN.md §3). The workspace sits under the calling market; its autonomy and excluded list are left alone.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { storeRef } from '~~/layers/core/server/utils/storeTenant'
import { businessSchema, intakeService } from '../../../services/intake.service'

export default defineApiHandler(async (event) =>
  intakeService.setStore(event.context.tenant, storeRef.parse(getRouterParam(event, 'ref')), businessSchema.omit({ excluded: true }).parse(await readBody(event))),
)
