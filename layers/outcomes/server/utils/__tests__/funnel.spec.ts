import { describe, expect, it } from 'vitest'
import { buildFunnel, type FirstReach } from '../funnel'
import type { BusinessModel } from '../../../../core/server/utils/businessModel'

const model: BusinessModel = {
  valueEvent: 'paid',
  actors: [
    {
      type: 'buyer',
      role: 'demand',
      label: 'Buyers',
      stages: [
        { name: 'signed_up', kind: 'signup', label: 'Signed up' },
        { name: 'paid', kind: 'value', label: 'Paid', expect: 0.5 },
      ],
    },
  ],
}
const d = (day: number) => new Date(Date.UTC(2026, 11, day))
const r = (ref: string, name: string, day: number): FirstReach => ({ actorType: 'buyer', actorRef: ref, name, first: d(day) })

describe('buildFunnel', () => {
  const rows = [r('a', 'signed_up', 1), r('a', 'paid', 2), r('b', 'signed_up', 5), r('c', 'signed_up', 6), r('c', 'paid', 7), r('z', 'signed_up', 20)]
  const f = buildFunnel(model, rows, d(4), d(10)).actors[0]!

  it('counts stages ever and in the window, ignoring reaches after until', () => {
    expect(f.stages.map((s) => [s.ever, s.inWindow])).toEqual([
      [3, 2],
      [2, 1],
    ])
  })

  it('computes steps for everyone and for the window cohort', () => {
    const step = f.steps[0]!
    expect(step.ever).toEqual({ from: 3, to: 2, rate: 2 / 3 })
    expect(step.window).toEqual({ from: 2, to: 1, rate: 0.5 })
    expect(step.expect).toBe(0.5)
  })

  it('rate is null when nobody reached the previous stage', () => {
    const empty = buildFunnel(model, [], d(1), d(2)).actors[0]!
    expect(empty.steps[0]!.ever).toEqual({ from: 0, to: 0, rate: null })
  })
})
