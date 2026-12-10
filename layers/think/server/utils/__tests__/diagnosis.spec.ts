import { describe, expect, it } from 'vitest'
import { actorConstraint, diagnose, MIN_SAMPLE } from '../diagnosis'
import { playsFor } from '../plays'
import type { ActorFunnel, StepStat } from '../../../../outcomes/server/utils/funnel'

const stat = (from: number, to: number): StepStat => ({ from, to, rate: from ? to / from : null })

function actor(type: string, role: ActorFunnel['role'], counts: number[], expects: number[]): ActorFunnel {
  const kinds = ['signup', 'activate', 'value', 'repeat'] as const
  const stages = counts.map((n, i) => ({ name: `s${i}`, kind: kinds[i]!, label: `Stage ${i}`, ever: n, inWindow: 0 }))
  return {
    type,
    role,
    label: type,
    stages,
    steps: stages.slice(1).map((s, i) => ({
      toStage: s.name,
      fromStage: stages[i]!.name,
      kind: s.kind,
      expect: expects[i]!,
      ever: stat(stages[i]!.ever, s.ever),
      window: stat(0, 0),
    })),
  }
}

describe('actorConstraint', () => {
  it('too few at the top is a volume problem at the top stage', () => {
    const c = actorConstraint(actor('buyer', 'demand', [5, 1], [0.3]))!
    expect(c).toMatchObject({ kind: 'volume', stage: 's0', from: 5 })
  })

  it('picks the worst step under its expected rate', () => {
    // s0→s1: 40% vs 30% fine; s1→s2: 2/40 = 5% vs 20% → 0.25
    const c = actorConstraint(actor('buyer', 'demand', [100, 40, 2], [0.3, 0.2]))!
    expect(c).toMatchObject({ kind: 'conversion', stage: 's2', fromStage: 's1', severity: 0.25 })
  })

  it('stops at a thin step; with no problem above it, the problem is volume there', () => {
    // s0→s1 fine (50%), but only 10 reach s1, below MIN_SAMPLE
    const c = actorConstraint(actor('buyer', 'demand', [MIN_SAMPLE, 10, 0], [0.3, 0.2]))!
    expect(c).toMatchObject({ kind: 'volume', stage: 's1', from: 10 })
  })

  it('healthy funnel → null', () => {
    expect(actorConstraint(actor('buyer', 'demand', [100, 50, 20], [0.3, 0.2]))).toBeNull()
  })
})

describe('diagnose', () => {
  it('picks the most severe constraint across actors', () => {
    const d = diagnose({
      since: '',
      until: '',
      actors: [actor('seller', 'supply', [30, 20, 1], [0.3, 0.2]), actor('buyer', 'demand', [400, 3], [0.3])],
    })
    expect(d.constraint).toMatchObject({ actorType: 'buyer', stage: 's1' })
    expect(d.byActor).toHaveLength(2)
  })
})

describe('playsFor', () => {
  it('offers plays for the role and stage kind, gates ads on weekly value', () => {
    const c = actorConstraint(actor('buyer', 'demand', [5], []))! // volume at a signup stage
    const plays = playsFor(c, 0, ['share-kit'])
    expect(plays.map((p) => p.key)).toContain('community-seeding')
    expect(plays.find((p) => p.key === 'share-kit')).toMatchObject({ allowed: false, blocked: 'Already running.' })
    expect(plays.every((p) => p.roles.includes('demand') && p.moves.includes('signup'))).toBe(true)
  })

  it('blocks paid ads until the business has enough weekly value', () => {
    const c = { ...actorConstraint(actor('buyer', 'demand', [5], []))!, stageKind: 'visit' as const }
    expect(playsFor(c, 3, []).find((p) => p.key === 'paid-ads')!.allowed).toBe(false)
    expect(playsFor(c, 12, []).find((p) => p.key === 'paid-ads')!.allowed).toBe(true)
  })
})

describe('play guides', () => {
  it('every play has steps and a material, with no em-dashes in the copy', async () => {
    const { PLAYS } = await import('../plays')
    for (const p of PLAYS) {
      expect(p.steps?.length, p.key).toBeGreaterThan(0)
      expect(p.material?.body, p.key).toBeTruthy()
      expect(JSON.stringify([p.steps, p.material]), p.key).not.toMatch(/[—–]/)
    }
  })
})
