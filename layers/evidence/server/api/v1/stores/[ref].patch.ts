// PATCH /api/v1/stores/:ref — { connected?, autonomy? }: the seller's choices, passed on by their market.
// connected: false turns ScaleX off for the store (no events, webhooks or suggestions) until it is turned back on.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { storeRef } from '~~/layers/core/server/utils/storeTenant'
import { intakeService, storeSettingsSchema } from '../../../services/intake.service'

export default defineApiHandler(async (event) =>
  intakeService.setStoreSettings(event.context.tenant, storeRef.parse(getRouterParam(event, 'ref')), storeSettingsSchema.parse(await readBody(event))),
)
