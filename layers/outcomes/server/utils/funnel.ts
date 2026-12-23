import type { Prisma } from '@prisma/client'
import { prisma } from '../../../core/server/utils/db'
import { notFound } from '../../../core/server/types/errors'
import { businessModelSchema, expectOf, type ActorRole, type BusinessModel, type StageKind } from '../../../core/server/utils/businessModel'
import { readProfile } from '../../../core/server/utils/businessProfile'

/** The first time one actor did one thing: all a funnel needs. */
export interface FirstReach {
  actorType: string
  actorRef: string
  name: string
  first: Date
}

export interface StepStat {
  from: number
  to: number
  /** to / from; null when nobody reached `from`. */
  rate: number | null
}

export interface ActorFunnel {
  type: string
  role: ActorRole
  label: string
  stages: { name: string; kind: StageKind; label: string; ever: number; inWindow: number }[]
  /** One per stage after the first: previous stage → this stage. */
  steps: {
    toStage: string
    fromStage: string
    kind: StageKind
    expect: number
    /** Everyone who ever reached `fromStage`. */
    ever: StepStat
    /** Only those who first reached `fromStage` inside the window: "how is it converting now". */
    window: StepStat
  }[]
}

export interface Funnel {
  since: string
  until: string
  actors: ActorFunnel[]
}

const stat = (from: number, to: number): StepStat => ({ from, to, rate: from ? to / from : null })

/** Pure: who reached what, by when → the funnel per actor. Reaches at or after `until` don't count. */
export function buildFunnel(model: BusinessModel, rows: FirstReach[], since: Date, until: Date): Funnel {
  // actorType → stage name → actorRef → first time
  const reached = new Map<string, Map<string, Map<string, Date>>>()
  for (const r of rows) {
    if (r.first >= until) continue
    const byName = reached.get(r.actorType) ?? reached.set(r.actorType, new Map()).get(r.actorType)!
    const refs = byName.get(r.name) ?? byName.set(r.name, new Map()).get(r.name)!
    refs.set(r.actorRef, r.first)
  }
  const inWindow = (d: Date) => d >= since && d < until

  const actors = model.actors.map((actor): ActorFunnel => {
    const of = (stage: string) => reached.get(actor.type)?.get(stage) ?? new Map<string, Date>()
    return {
      type: actor.type,
      role: actor.role,
      label: actor.label,
      stages: actor.stages.map((s) => {
        const refs = [...of(s.name).values()]
        return { name: s.name, kind: s.kind, label: s.label, ever: refs.length, inWindow: refs.filter(inWindow).length }
      }),
      steps: actor.stages.slice(1).map((s, i) => {
        const prev = actor.stages[i]!
        const from = of(prev.name)
        const to = of(s.name)
        const cohort = [...from].filter(([, d]) => inWindow(d)).map(([ref]) => ref)
        return {
          toStage: s.name,
          fromStage: prev.name,
          kind: s.kind,
          expect: expectOf(s),
          ever: stat(from.size, [...from.keys()].filter((ref) => to.has(ref)).length),
          window: stat(cohort.length, cohort.filter((ref) => to.has(ref)).length),
        }
      }),
    }
  })
  return { since: since.toISOString(), until: until.toISOString(), actors }
}

/** Events that count: not by an excluded actor, not caused by one (a team member's test order). */
export const counted = (tenant: string, excluded: string[]): Prisma.EventWhereInput => ({
  tenant,
  actorRef: { notIn: excluded },
  OR: [{ causedBy: null }, { causedBy: { notIn: excluded } }],
})

export async function loadBusiness(tenant: string) {
  const row = await prisma.business.findUnique({ where: { tenant } })
  if (!row) throw notFound('Business')
  // A store also leaves out its market's team and test accounts (a team buyer is a team buyer everywhere).
  const market = row.parent ? await prisma.business.findUnique({ where: { tenant: row.parent }, select: { excluded: true } }) : null
  return {
    ...row,
    ownExcluded: row.excluded,
    excluded: [...new Set([...row.excluded, ...(market?.excluded ?? [])])],
    model: businessModelSchema.parse(row.model),
    profile: readProfile(row.profile),
  }
}

/**
 * Every actor's first reach of every event name.
 * ponytail: whole history in memory; fine to ~1M events, then a materialised first-reach table.
 */
export async function loadReaches(tenant: string, excluded: string[]): Promise<FirstReach[]> {
  const groups = await prisma.event.groupBy({
    by: ['actorType', 'actorRef', 'name'],
    where: counted(tenant, excluded),
    _min: { at: true },
  })
  return groups.map((g) => ({ actorType: g.actorType, actorRef: g.actorRef, name: g.name, first: g._min.at! }))
}

/** The value event over a window: how many, and how much (minor units). */
export async function loadValue(tenant: string, excluded: string[], valueEvent: string, since: Date, until: Date) {
  const r = await prisma.event.aggregate({
    where: { ...counted(tenant, excluded), name: valueEvent, at: { gte: since, lt: until } },
    _count: true,
    _sum: { value: true },
  })
  return { count: r._count, sumMinor: r._sum.value ?? 0 }
}

/** The value event per UTC day over a window, every day present (zeros included). */
export async function loadDaily(tenant: string, excluded: string[], valueEvent: string, since: Date, until: Date) {
  // ponytail: rows pulled and bucketed here; a date_trunc GROUP BY once a window holds ~100k events.
  const rows = await prisma.event.findMany({
    where: { ...counted(tenant, excluded), name: valueEvent, at: { gte: since, lt: until } },
    select: { at: true, value: true },
  })
  const days = new Map<string, { date: string; value: number; sumMinor: number }>()
  for (let t = Date.UTC(since.getUTCFullYear(), since.getUTCMonth(), since.getUTCDate()); t < until.getTime(); t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10)
    days.set(date, { date, value: 0, sumMinor: 0 })
  }
  for (const r of rows) {
    const d = days.get(r.at.toISOString().slice(0, 10))
    if (d) (d.value++, (d.sumMinor += r.value ?? 0))
  }
  return [...days.values()]
}
