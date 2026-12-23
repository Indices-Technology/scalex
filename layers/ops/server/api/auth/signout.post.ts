// POST /api/auth/signout — end the ScaleX session.
// ponytail: the Eigen session stays; add Eigen's end-session step if shared computers matter.
import { eigenSettings, personSession } from '~~/layers/core/server/utils/eigen'

export default defineEventHandler(async (event) => {
  if (eigenSettings()) await (await personSession(event)).clear()
  return { success: true }
})
