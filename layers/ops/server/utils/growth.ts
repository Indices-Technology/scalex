import { prisma } from '~~/layers/core/server/utils/db'
import { buildFunnel, loadBusiness, loadDaily, loadReaches, loadValue } from '~~/layers/outcomes/server/utils/funnel'
import { diagnose } from '~~/layers/think/server/utils/diagnosis'
import { PLAYS, playsFor } from '~~/layers/think/server/utils/plays'
import { experimentService } from '~~/layers/decide/server/services/experiment.service'
import { actionService } from '~~/layers/act/server/services/action.service'

const DAY = 86_400_000

/** Everything the growth page shows for one business: funnel → constraint → plays → experiments. */
export async function buildGrowth(tenant: string, days = 28) {
  const business = await loadBusiness(tenant)
  const now = new Date()
  const since = new Date(now.getTime() - days * DAY)
  const rows = await loadReaches(tenant, business.excluded)
  const funnel = buildFunnel(business.model, rows, since, now)
  const diagnosis = diagnose(funnel)
  const [value, week, daily, experiments, actions, events, last] = await Promise.all([
    loadValue(tenant, business.excluded, business.model.valueEvent, since, now),
    loadValue(tenant, business.excluded, business.model.valueEvent, new Date(now.getTime() - 7 * DAY), now),
    loadDaily(tenant, business.excluded, business.model.valueEvent, since, now),
    experimentService.list(tenant, business.model, business.excluded, rows),
    actionService.list(tenant),
    prisma.event.count({ where: { tenant } }),
    prisma.event.findFirst({ where: { tenant }, orderBy: { receivedAt: 'desc' }, select: { receivedAt: true } }),
  ])
  const running = experiments.filter((e) => e.status === 'RUNNING').map((e) => e.playKey)
  return {
    business: { tenant, name: business.name, model: business.model, excluded: business.excluded },
    days,
    funnel,
    diagnosis,
    value,
    weeklyValue: week.count,
    daily,
    plays: diagnosis.constraint ? playsFor(diagnosis.constraint, week.count, running) : [],
    // Every stage a person may choose to push instead of the constraint, with its plays.
    targets: business.model.actors.flatMap((a) =>
      a.stages.map((s) => ({
        actorType: a.type,
        stage: s.name,
        label: `${a.label}: ${s.label}`,
        plays: playsFor({ role: a.role, stageKind: s.kind }, week.count, running),
      })),
    ).filter((t) => t.plays.length),
    experiments: experiments.map((e) => ({ ...e, canDraft: e.status === 'RUNNING' && actionService.canDraft(tenant, e.playKey) })),
    actions,
    feed: { events, lastReceivedAt: last?.receivedAt ?? null },
  }
}

export type Growth = Awaited<ReturnType<typeof buildGrowth>>

export async function buildPlaybook() {
  return { plays: PLAYS, results: await experimentService.playbook() }
}
