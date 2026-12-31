// POST /api/v1/pulse/refresh — { country }: read the papers and publish a fresh pulse. For a caller with an
// hourly scheduler (ours runs daily). At most every 30 minutes, whoever asks.
import { z } from 'zod'
import { defineApiHandler } from '~~/layers/core/server/utils/handler'
import { COUNTRIES } from '~~/layers/sources/server/utils/dataCatalog'
import { pulseService } from '~~/layers/analytics/server/services/pulse.service'

const body = z.object({ country: z.string().refine((c) => Object.hasOwn(COUNTRIES, c), 'That country is not set up') })

export default defineApiHandler(async (event) => pulseService.refresh(body.parse(await readBody(event)).country))
