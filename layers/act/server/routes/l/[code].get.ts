// GET /l/:code — a tracked link from a post ScaleX made. Counts a person's visit as the business's
// `link_opened` event (robots and link previews are sent on but not counted), then sends them to the
// product with `src=<code>`, which the market keeps on the order. Public: buyers have no account here.
import { randomUUID } from 'node:crypto'
import { prisma } from '~~/layers/core/server/utils/db'
import { logger } from '~~/layers/core/server/utils/logger'
import { destination, isBot, visitorRef } from '../../utils/links'

export default defineEventHandler(async (event) => {
  const code = getRouterParam(event, 'code') ?? ''
  const link = /^[A-Za-z0-9_-]{4,32}$/.test(code) ? await prisma.link.findUnique({ where: { code } }) : null
  if (!link) throw createError({ statusCode: 404, statusMessage: 'Link not found' })

  const ua = getHeader(event, 'user-agent') ?? ''
  const ip = getHeader(event, 'x-forwarded-for')?.split(',')[0]?.trim() || null
  if (!isBot(ua, ip)) {
    const now = new Date()
    // Awaited (a serverless function may stop once it answers), but never fails the buyer.
    await prisma.business
      .findUnique({ where: { tenant: link.tenant }, select: { disconnectedAt: true } })
      .then((b) =>
        b && !b.disconnectedAt
          ? prisma.event.create({
              data: {
                tenant: link.tenant,
                eventId: `link_opened:${randomUUID()}`,
                actorType: 'visitor',
                actorRef: visitorRef(ip, ua, process.env.SCALEX_TOKEN_KEY ?? '', now.toISOString().slice(0, 10)),
                name: 'link_opened',
                at: now,
                source: link.code,
                props: { channel: link.channel },
              },
            })
          : undefined,
      )
      .catch((e) => logger.logError('[l] could not count visit', e, { code }))
  }
  return sendRedirect(event, destination(link.url, link.code), 302)
})
