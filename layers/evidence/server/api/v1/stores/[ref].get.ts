// GET /api/v1/stores/:ref — one store's settings: { tenant, name, connected, autonomy, owners }.
// ScaleX holds these; the market shows them to its seller (docs/CONNECTORS.md). 404 = no workspace yet.
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { storeRef } from '~~/layers/core/server/utils/storeTenant'
import { intakeService } from '../../../services/intake.service'

export default defineApiHandler(async (event) => intakeService.storeSettings(event.context.tenant, storeRef.parse(getRouterParam(event, 'ref'))))
