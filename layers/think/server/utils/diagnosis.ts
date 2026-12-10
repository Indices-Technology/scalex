import type { ActorRole, StageKind } from '../../../core/server/utils/businessModel'
import type { ActorFunnel, Funnel } from '../../../outcomes/server/utils/funnel'

/** Below this many people a rate is noise, not evidence. */
export const MIN_SAMPLE = 20

/** Where one actor's funnel is stuck. */
export interface Constraint {
  actorType: string
  actorLabel: string
  role: ActorRole
  /** volume: too few people to learn from. conversion: people arrive but don't move on. */
  kind: 'volume' | 'conversion'
  /** The stage to move more people into. */
  stage: string
  stageLabel: string
  stageKind: StageKind
  fromStage: string | null
  from: number
  to: number
  rate: number | null
  expect: number | null
  /** Lower is worse; under 1 is a problem. Compares constraints across actors. */
  severity: number
  sentence: string
}

export interface Diagnosis {
  /** The one thing to fix first, or null when every funnel looks healthy. */
  constraint: Constraint | null
  byActor: { actorType: string; constraint: Constraint | null }[]
}

const pct = (r: number) => `${Math.round(r * 1000) / 10}%`

/**
 * Pure. Walks each actor's funnel top-down. The worst measurable step below its expected rate is
 * the constraint; if none, the first step with too few people means "grow the top" (volume).
 * Uses the recent window when it has enough people, otherwise all history.
 */
export function actorConstraint(a: ActorFunnel): Constraint | null {
  const base = { actorType: a.type, actorLabel: a.label, role: a.role }
  const top = a.stages[0]!
  const volume = (stage: (typeof a.stages)[number], n: number): Constraint => ({
    ...base,
    kind: 'volume',
    stage: stage.name,
    stageLabel: stage.label,
    stageKind: stage.kind,
    fromStage: null,
    from: n,
    to: n,
    rate: null,
    expect: null,
    severity: n / MIN_SAMPLE,
    sentence: `Only ${n} ${a.label.toLowerCase()} have reached "${stage.label}". That is too few to learn from, so the first job is getting more people there.`,
  })
  if (top.ever < MIN_SAMPLE) return volume(top, top.ever)

  let worst: Constraint | null = null
  for (const step of a.steps) {
    const s = step.window.from >= MIN_SAMPLE ? step.window : step.ever
    if (s.from < MIN_SAMPLE) {
      // Nothing below here can be measured yet.
      if (!worst) return volume(a.stages.find((x) => x.name === step.fromStage)!, s.from)
      break
    }
    const score = s.rate! / step.expect
    if (score >= 1 || (worst && score >= worst.severity)) continue
    const to = a.stages.find((x) => x.name === step.toStage)!
    const from = a.stages.find((x) => x.name === step.fromStage)!
    worst = {
      ...base,
      kind: 'conversion',
      stage: to.name,
      stageLabel: to.label,
      stageKind: to.kind,
      fromStage: from.name,
      from: s.from,
      to: s.to,
      rate: s.rate,
      expect: step.expect,
      severity: score,
      sentence: `${s.to} of ${s.from} ${a.label.toLowerCase()} who reached "${from.label}" went on to "${to.label}" (${pct(s.rate!)}; a healthy business sees about ${pct(step.expect)}).`,
    }
  }
  return worst
}

/** The constraint to fix first: the most severe across actors; demand wins a tie. */
export function diagnose(funnel: Funnel): Diagnosis {
  const byActor = funnel.actors.map((a) => ({ actorType: a.type, constraint: actorConstraint(a) }))
  const order = (c: Constraint) => c.severity + (c.role === 'demand' ? 0 : 1e-9)
  const constraint = byActor
    .map((b) => b.constraint)
    .filter((c): c is Constraint => !!c)
    .sort((x, y) => order(x) - order(y))[0] ?? null
  return { constraint, byActor }
}
