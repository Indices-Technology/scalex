import { Prisma } from '@prisma/client'
import { prisma } from '~~/layers/core/server/utils/db'
import { logger } from '~~/layers/core/server/utils/logger'
import { AppError, notFound } from '~~/layers/core/server/types/errors'
import { DATA_SOURCES, type DataSourceDef, type PlaceDef } from '~~/layers/sources/server/utils/dataCatalog'
import { COLLECTORS, type Reading } from '~~/layers/sources/server/utils/readings'
import { parsePartnerCsv, type Problem } from '~~/layers/sources/server/utils/partnerCsv'
import type { Headline } from '~~/layers/sources/server/utils/news'
import { JUMP_DAYS, planIngest, type HeldRow } from '../utils/ingest'

/** A published number with what think needs to explain it. */
export interface Fact {
  series: string
  name: string
  placeId: string
  /** Names from the state down, e.g. ['Borno', 'Maiduguri', 'Monday Market']. Empty = whole country or world. */
  places: string[]
  at: string
  value: number
  unit: string
  source: string
  sourceUrl: string
}

const toDate = (at: string) => new Date(`${at}T00:00:00Z`)
const toDay = (d: Date) => d.toISOString().slice(0, 10)
const daysAgo = (n: number, now = new Date()) => new Date(now.getTime() - n * 864e5)
/** Rows per statement: Postgres allows 65,535 values in one. */
const PART = 2000
const LOCK_MINUTES = 10
const IN_FORCE = { status: 'PUBLISHED', supersededAt: null } as const

const defOf = (id: string) => {
  const def = DATA_SOURCES.find((s) => s.id === id)
  if (!def) throw notFound('Data source')
  return def
}

async function store(def: DataSourceDef, runId: string, readings: Reading[]) {
  if (!readings.length) return { added: 0, revised: 0, held: 0 }
  const places = new Map<string, PlaceDef>(readings.flatMap((r) => r.place.map((p) => [p.id, p] as const)))
  const series = new Map(readings.map((r) => [r.series, { id: r.series, name: r.name, category: r.series.split('.')[0]! }]))
  // Parents before children, for the foreign key.
  await prisma.place.createMany({ data: [...places.values()].sort((a, b) => a.id.split('/').length - b.id.split('/').length), skipDuplicates: true })
  await prisma.series.createMany({ data: [...series.values()], skipDuplicates: true })

  // From a little before the batch, so its first readings have something to be checked against.
  const first = readings.reduce((min, r) => (r.at < min ? r.at : min), readings[0]!.at)
  const rows = await prisma.observation.findMany({
    where: { sourceId: def.id, at: { gte: daysAgo(JUMP_DAYS, toDate(first)) } },
    select: { id: true, seriesId: true, placeId: true, unit: true, at: true, value: true, revision: true, status: true, supersededAt: true },
  })
  const existing = rows.map(({ supersededAt, at, ...r }): HeldRow => ({ ...r, at: toDay(at), superseded: !!supersededAt }))
  const plan = planIngest(readings, existing, { autoPublish: def.autoPublish, today: toDay(new Date()) })

  // Each part stands on its own, so a run cut off half way is simply finished by the next one.
  for (let i = 0; i < plan.length; i += PART) {
    const part = plan.slice(i, i + PART)
    await prisma.$transaction([
      prisma.observation.updateMany({ where: { id: { in: part.flatMap((p) => p.replaces ?? []) } }, data: { supersededAt: new Date() } }),
      prisma.observation.createMany({ data: part.map(({ replaces: _, ...p }) => ({ ...p, at: toDate(p.at), sourceId: def.id, runId })) }),
    ])
  }
  return {
    added: plan.filter((p) => p.status === 'PUBLISHED' && !p.replaces).length,
    revised: plan.filter((p) => p.replaces).length,
    held: plan.filter((p) => p.status === 'HELD').length,
  }
}

/** One recorded run: takes the source's lock, does the work, and writes down how it went either way. */
async function run(def: DataSourceDef, work: () => Promise<{ readings: Reading[]; problems: Problem[] }>, raw?: string) {
  const { country: _, id, ...data } = def
  const row = { ...data, tenant: def.tenant ?? null }
  await prisma.dataSource.upsert({ where: { id }, create: { id, ...row }, update: row })
  const stale = new Date(Date.now() - LOCK_MINUTES * 60_000)
  const { count } = await prisma.dataSource.updateMany({ where: { id, OR: [{ lockedAt: null }, { lockedAt: { lt: stale } }] }, data: { lockedAt: new Date() } })
  if (!count) throw new AppError('BUSY', `${def.name} is already being collected. Try again in ${LOCK_MINUTES} minutes.`, 409)
  // Whoever held the lock before us was cut off.
  await prisma.collectionRun.updateMany({ where: { sourceId: id, status: 'RUNNING' }, data: { status: 'FAILED', error: 'Cut off before it finished', finishedAt: new Date() } })
  const { id: runId } = await prisma.collectionRun.create({ data: { sourceId: id, raw } })
  try {
    const { readings, problems } = await work()
    if (!readings.length && !problems.length) throw new Error('Answered with no usable numbers')
    const counts = await store(def, runId, readings)
    const done = { received: readings.length + problems.length, ...counts }
    await prisma.collectionRun.update({
      where: { id: runId },
      data: { ...done, status: 'OK', finishedAt: new Date(), problems: problems.slice(0, 100) as unknown as Prisma.InputJsonValue },
    })
    return { runId, ...done, problems }
  } catch (error) {
    await prisma.collectionRun.update({ where: { id: runId }, data: { status: 'FAILED', finishedAt: new Date(), error: (error as Error).message.slice(0, 500) } })
    throw error
  } finally {
    await prisma.dataSource.update({ where: { id }, data: { lockedAt: null } })
  }
}

export const marketDataService = {
  /**
   * Collect one source. The first time takes its whole history; after that the last 400 days, which is
   * enough to pick up corrections. A failure is recorded and returned, so one source never stops another.
   */
  async collect(id: string, requestId?: string) {
    const def = defOf(id)
    const collector = COLLECTORS[id]
    if (!collector) throw new AppError('NOT_COLLECTED', `${def.name} sends its numbers to us`)
    try {
      const before = await prisma.collectionRun.findFirst({ where: { sourceId: id, status: 'OK' }, select: { id: true } })
      const since = before ? toDay(daysAgo(400)) : '1900-01-01'
      const { problems: _, ...done } = await run(def, async () => ({ readings: await collector(since), problems: [] }))
      return done
    } catch (error) {
      logger.logError('[market-data] collection failed', error, { source: id, requestId })
      return { error: (error as Error).message.slice(0, 200) }
    }
  },

  /** A partner's file. `check` reads it and reports, saving nothing. */
  async submit(tenant: string, sourceId: string, csv: string, check: boolean) {
    const def = DATA_SOURCES.find((s) => s.id === sourceId && s.tenant === tenant)
    if (!def) throw notFound('Data source')
    const known = new Map((await prisma.series.findMany({ select: { id: true, name: true } })).map((s) => [s.id, s.name]))
    const parsed = parsePartnerCsv(csv, def.country, known)
    if (check || !parsed.readings.length) return { saved: false, good: parsed.readings.length, bad: parsed.problems.length, problems: parsed.problems.slice(0, 100) }
    const { problems, ...done } = await run(def, async () => parsed, csv)
    return { saved: true, good: parsed.readings.length, bad: problems.length, problems: problems.slice(0, 100), ...done }
  },

  /** Let a run's held numbers out, or refuse them. A released number replaces the one in force. */
  async review(runId: string, release: boolean) {
    if (!release) return (await prisma.observation.updateMany({ where: { runId, status: 'HELD' }, data: { status: 'REJECTED' } })).count
    const [, released] = await prisma.$transaction([
      prisma.$executeRaw`UPDATE "Observation" o SET "supersededAt" = now() FROM "Observation" h
        WHERE h."runId" = ${runId} AND h.status = 'HELD' AND o.status = 'PUBLISHED' AND o."supersededAt" IS NULL
          AND o."seriesId" = h."seriesId" AND o."placeId" = h."placeId" AND o."sourceId" = h."sourceId" AND o.unit = h.unit AND o.at = h.at`,
      prisma.observation.updateMany({ where: { runId, status: 'HELD' }, data: { status: 'PUBLISHED' } }),
    ])
    return released.count
  },

  held: (runId: string) =>
    prisma.observation.findMany({
      where: { runId, status: 'HELD' }, orderBy: { id: 'asc' }, take: 500,
      select: { seriesId: true, placeId: true, at: true, value: true, unit: true, heldReason: true },
    }),

  /** Is every source alive? `late` = its newest number is older than it should be. */
  async health() {
    const [sources, latest, waiting, runs] = await Promise.all([
      prisma.dataSource.findMany({ orderBy: { id: 'asc' } }),
      prisma.observation.groupBy({ by: ['sourceId'], where: IN_FORCE, _max: { at: true }, _count: true }),
      prisma.observation.groupBy({ by: ['sourceId'], where: { status: 'HELD' }, _count: true }),
      prisma.collectionRun.findMany({ orderBy: { startedAt: 'desc' }, take: 50, omit: { raw: true } }),
    ])
    return {
      sources: sources.map((s) => {
        const l = latest.find((x) => x.sourceId === s.id)
        const newest = l?._max.at ?? null
        return {
          id: s.id, name: s.name, numbers: l?._count ?? 0, newest: newest && toDay(newest), held: waiting.find((x) => x.sourceId === s.id)?._count ?? 0,
          late: !newest || newest < daysAgo(s.lateAfterDays), lastRun: runs.find((r) => r.sourceId === s.id) ?? null,
        }
      }),
      runs,
    }
  },

  async saveHeadlines(country: string, rows: Headline[]) {
    const { count } = await prisma.headline.createMany({
      data: rows.map((h) => ({ country, link: h.link, title: h.title, source: h.source, published: h.published ? new Date(h.published) : null })),
      skipDuplicates: true,
    })
    return count
  },

  /** What think explains: 120 days of numbers in force (two monthly editions, the older up to 120 days back) and 3 days of news. */
  async recent(country: string, now = new Date()): Promise<{ facts: Fact[]; headlines: Headline[] }> {
    const [rows, headlines, named] = await Promise.all([
      prisma.observation.findMany({
        where: { ...IN_FORCE, at: { gte: daysAgo(120, now), lte: now }, OR: [{ placeId: { in: ['world', country] } }, { placeId: { startsWith: `${country}/` } }] },
        select: { seriesId: true, placeId: true, at: true, value: true, unit: true, series: { select: { name: true } }, source: { select: { name: true, url: true } } },
        orderBy: { at: 'asc' },
      }),
      prisma.headline.findMany({ where: { country, published: { gte: daysAgo(3, now), lte: now } }, orderBy: { published: 'desc' }, take: 500 }),
      prisma.place.findMany({ where: { id: { startsWith: `${country}/` } }, select: { id: true, name: true } }),
    ])
    const names = new Map(named.map((p) => [p.id, p.name]))
    return {
      facts: rows.map((r) => {
        const parts = r.placeId.split('/')
        const places = parts.slice(1).map((part, i) => names.get(parts.slice(0, i + 2).join('/')) ?? part)
        return { series: r.seriesId, name: r.series.name, placeId: r.placeId, places, at: toDay(r.at), value: r.value, unit: r.unit, source: r.source.name, sourceUrl: r.source.url }
      }),
      headlines: headlines.map((h) => ({ title: h.title, link: h.link, source: h.source, published: h.published!.toISOString() })),
    }
  },

  // ── For charts, infographics and the public site ──────────────────────────────────────────────

  /** What we measure, and how far back it goes. */
  async catalogue() {
    const [series, span] = await Promise.all([
      prisma.series.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] }),
      prisma.observation.groupBy({ by: ['seriesId'], where: IN_FORCE, _min: { at: true }, _max: { at: true }, _count: true }),
    ])
    const by = new Map(span.map((s) => [s.seriesId, s]))
    return series.flatMap((s) => {
      const x = by.get(s.id)
      return x ? [{ ...s, from: toDay(x._min.at!), to: toDay(x._max.at!), numbers: x._count }] : []
    })
  },

  places: (parentId: string) => prisma.place.findMany({ where: { parentId }, orderBy: { name: 'asc' }, select: { id: true, name: true, kind: true } }),

  /** One source's numbers for one thing in one unit, place by place, inside an area. */
  async readings(seriesId: string, area: string, sourceName: string, unit: string, from: string) {
    const rows = await prisma.observation.findMany({
      where: { ...IN_FORCE, seriesId, unit, source: { name: sourceName }, at: { gte: toDate(from) }, OR: [{ placeId: area }, { placeId: { startsWith: `${area}/` } }] },
      select: { placeId: true, at: true, value: true, source: { select: { name: true, url: true, licence: true, credit: true } } }, orderBy: { at: 'asc' },
    })
    return { source: rows[0]?.source ?? null, rows: rows.map((r) => ({ placeId: r.placeId, at: toDay(r.at), value: r.value })) }
  },

  /** Price indexes for a country and each of its states, as published. Never averaged. One source and one base year: the newest. */
  async index(seriesIds: string[], country: string) {
    const rows = await prisma.observation.findMany({
      where: { ...IN_FORCE, seriesId: { in: seriesIds }, place: { OR: [{ id: country }, { parentId: country, kind: 'STATE' }] } },
      select: { seriesId: true, placeId: true, at: true, value: true, unit: true, place: { select: { name: true } }, source: { select: { name: true, url: true, credit: true } } },
      orderBy: { at: 'desc' },
    })
    const first = rows[0]
    const same = rows.filter((r) => r.unit === first!.unit && r.source.name === first!.source.name)
    return { source: first?.source ?? null, rows: same.map((r) => ({ series: r.seriesId, placeId: r.placeId, place: r.place.name, at: toDay(r.at), value: r.value })) }
  },

  /**
   * One series over time for a place: the middle, lowest and highest price of all the markets inside it,
   * and how many there were. A line per source and unit, never mixed. `markets` changes from month to
   * month, so a chart must show it: more markets can move the middle without any price changing.
   */
  async history(seriesId: string, placeId: string, from: string, to: string) {
    const series = await prisma.series.findUnique({ where: { id: seriesId } })
    if (!series) throw notFound('Series')
    const [place, rows] = await Promise.all([
      prisma.place.findUnique({ where: { id: placeId }, select: { id: true, name: true, kind: true } }),
      prisma.$queryRaw<{ sourceId: string; unit: string; at: Date; median: number; low: number; high: number; markets: number }[]>`
        SELECT "sourceId", unit, at, percentile_cont(0.5) WITHIN GROUP (ORDER BY value) AS median,
               min(value) AS low, max(value) AS high, count(*)::int AS markets
        FROM "Observation"
        WHERE "seriesId" = ${seriesId} AND ("placeId" = ${placeId} OR starts_with("placeId", ${`${placeId}/`}))
          AND status = 'PUBLISHED' AND "supersededAt" IS NULL AND at BETWEEN ${toDate(from)}::date AND ${toDate(to)}::date
        GROUP BY "sourceId", unit, at ORDER BY at`,
    ])
    if (!place) throw notFound('Place')
    const sources = await prisma.dataSource.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.sourceId))] } }, select: { id: true, name: true, url: true, licence: true, credit: true } })
    const lines = new Map<string, { source: (typeof sources)[number]; unit: string; points: { at: string; median: number; low: number; high: number; markets: number }[] }>()
    for (const { sourceId, unit, at, ...p } of rows) {
      const key = `${sourceId}|${unit}`
      if (!lines.has(key)) lines.set(key, { source: sources.find((s) => s.id === sourceId)!, unit, points: [] })
      lines.get(key)!.points.push({ at: toDay(at), ...p })
    }
    return { series, place, lines: [...lines.values()] }
  },
}
