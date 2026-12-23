import { z } from 'zod'
import type { Experiment } from '@prisma/client'
import { prisma } from '~~/layers/core/server/utils/db'
import { AppError, notFound } from '~~/layers/core/server/types/errors'
import { buildFunnel, counted, loadBusiness, loadReaches, loadValue, type FirstReach, type StepStat } from '~~/layers/outcomes/server/utils/funnel'
import { playByKey } from '~~/layers/think/server/utils/plays'
import type { BusinessModel } from '~~/layers/core/server/utils/businessModel'

const DAY = 86_400_000
const code = z.string().trim().min(1).max(100)

export const startSchema = z.object({
  playKey: z.string().trim().min(1).max(60),
  actorType: z.string().trim().min(1).max(60),
  stage: z.string().trim().min(1).max(60),
  days: z.coerce.number().int().min(7).max(90).default(14),
  sources: z.array(code).max(50).default([]),
  hypothesis: z.string().trim().max(500).optional(),
  budgetMinor: z.number().int().nonnegative().optional(),
})

export const stopSchema = z.object({
  verdict: z.enum(['WON', 'LOST', 'INCONCLUSIVE']),
  notes: z.string().trim().min(1, 'Say what you learned, in a sentence').max(1000),
})

/** One window of the experiment's step: how many reached the stage, and the step into it. */
export interface Window {
  days: number
  reached: number
  step: StepStat | null
}

/** The step into `stage` over [since, until): pure, from first reaches. */
export function windowOf(model: BusinessModel, rows: FirstReach[], actorType: string, stage: string, since: Date, until: Date): Window {
  const a = buildFunnel(model, rows, since, until).actors.find((x) => x.type === actorType)
  return {
    days: Math.max(1, Math.round((until.getTime() - since.getTime()) / DAY)),
    reached: a?.stages.find((s) => s.name === stage)?.inWindow ?? 0,
    step: a?.steps.find((s) => s.toStage === stage)?.window ?? null,
  }
}

export const experimentService = {
  async start(tenant: string, body: z.infer<typeof startSchema>) {
    const business = await loadBusiness(tenant)
    const actor = business.model.actors.find((a) => a.type === body.actorType)
    const stage = actor?.stages.find((s) => s.name === body.stage)
    if (!actor || !stage) throw new AppError('UNKNOWN_STAGE', 'That actor or stage is not in this business model', 400, 'stage')
    const play = playByKey(body.playKey)
    if (!play) throw new AppError('UNKNOWN_PLAY', 'No such play', 400, 'playKey')
    if (!play.roles.includes(actor.role) || !play.moves.includes(stage.kind)) {
      throw new AppError('PLAY_MISMATCH', `${play.name} does not move ${actor.label.toLowerCase()} into "${stage.label}"`, 400, 'playKey')
    }
    const now = new Date()
    if (play.minWeeklyValue) {
      const week = await loadValue(tenant, business.excluded, business.model.valueEvent, new Date(now.getTime() - 7 * DAY), now)
      if (week.count < play.minWeeklyValue) {
        throw new AppError('GATED', `${play.name} needs ${play.minWeeklyValue} value events a week first (now ${week.count})`, 409)
      }
    }
    const clash = await prisma.experiment.findFirst({
      where: { tenant, status: 'RUNNING', playKey: play.key, actorType: actor.type, stage: stage.name },
    })
    if (clash) throw new AppError('ALREADY_RUNNING', 'This play is already running on that stage', 409)

    // Baseline: the same length of time just before the start.
    const rows = await loadReaches(tenant, business.excluded)
    const baseline = windowOf(business.model, rows, actor.type, stage.name, new Date(now.getTime() - body.days * DAY), now)
    const row = await prisma.experiment.create({
      data: {
        tenant,
        playKey: play.key,
        actorType: actor.type,
        stage: stage.name,
        hypothesis: body.hypothesis || `${play.name} gets more ${actor.label.toLowerCase()} to "${stage.label}" than the ${body.days} days before it.`,
        sources: body.sources,
        startedAt: now,
        endsAt: new Date(now.getTime() + body.days * DAY),
        baseline: baseline as object,
        budgetMinor: body.budgetMinor ?? null,
      },
    })
    return row
  },

  async stop(tenant: string, id: string, body: z.infer<typeof stopSchema>) {
    const row = await prisma.experiment.findFirst({ where: { id, tenant } })
    if (!row) throw notFound('Experiment')
    if (row.status !== 'RUNNING') throw new AppError('NOT_RUNNING', 'Already stopped', 409)
    return prisma.experiment.update({
      where: { id },
      data: { status: 'STOPPED', verdict: body.verdict, notes: body.notes, stoppedAt: new Date() },
    })
  },

  /** Every experiment of a business with its result so far, newest first. */
  async list(tenant: string, model: BusinessModel, excluded: string[], rows: FirstReach[]) {
    const list = await prisma.experiment.findMany({ where: { tenant }, orderBy: { startedAt: 'desc' }, take: 100 })
    const now = new Date()
    return Promise.all(
      list.map(async (e: Experiment) => {
        const until = e.stoppedAt ?? (now < e.endsAt ? now : e.endsAt)
        const attributed = e.sources.length
          ? (
              await prisma.event.groupBy({
                by: ['actorRef'],
                where: { ...counted(tenant, excluded), name: e.stage, source: { in: e.sources }, at: { gte: e.startedAt, lt: until } },
              })
            ).length
          : null
        return {
          id: e.id,
          playKey: e.playKey,
          playName: playByKey(e.playKey)?.name ?? e.playKey,
          actorType: e.actorType,
          stage: e.stage,
          hypothesis: e.hypothesis,
          sources: e.sources,
          status: e.status,
          verdict: e.verdict,
          notes: e.notes,
          startedAt: e.startedAt,
          endsAt: e.endsAt,
          due: e.status === 'RUNNING' && now >= e.endsAt,
          baseline: e.baseline as unknown as Window,
          result: windowOf(model, rows, e.actorType, e.stage, e.startedAt, until),
          attributed,
        }
      }),
    )
  },

  /** What every play has achieved, across every business: the playbook. Counts and lessons only. */
  async playbook(lessonsFrom?: string[]) {
    const done = await prisma.experiment.findMany({
      where: { status: 'STOPPED' },
      select: { tenant: true, playKey: true, verdict: true, notes: true, stoppedAt: true },
      orderBy: { stoppedAt: 'desc' },
      take: 500,
    })
    const by = new Map<string, { playKey: string; won: number; lost: number; inconclusive: number; lessons: string[] }>()
    for (const e of done) {
      const p = by.get(e.playKey) ?? by.set(e.playKey, { playKey: e.playKey, won: 0, lost: 0, inconclusive: 0, lessons: [] }).get(e.playKey)!
      if (e.verdict === 'WON') p.won++
      else if (e.verdict === 'LOST') p.lost++
      else p.inconclusive++
      if (p.lessons.length < 5 && (!lessonsFrom || lessonsFrom.includes(e.tenant))) p.lessons.push(e.notes)
    }
    return [...by.values()].map((p) => ({ ...p, playName: playByKey(p.playKey)?.name ?? p.playKey }))
  },
}
