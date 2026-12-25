/**
 * The one gate every number passes, whoever sent it. Decides, without touching the database: is it new,
 * a correction, something we already hold, or something a person should look at first.
 */
import type { Reading } from '../../../sources/server/utils/readings'

export interface HeldRow {
  id: number
  seriesId: string
  placeId: string
  unit: string
  at: string
  value: number
  revision: number
  status: 'PUBLISHED' | 'HELD' | 'REJECTED'
  superseded: boolean
}

export interface PlannedRow {
  seriesId: string
  placeId: string
  unit: string
  at: string
  value: number
  revision: number
  status: 'PUBLISHED' | 'HELD'
  heldReason: string | null
  /** The published number this one replaces. */
  replaces: number | null
}

/**
 * A jump this big is far more often a mistake than a price. Checked against the last good number up to 100
 * days back: WFP's sugar was wrong for three months running in 2026, and a shorter look-back let the second
 * month in and then held the correct price after it.
 */
export const JUMP = 3
export const JUMP_DAYS = 100

const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5
export const placeIdOf = (r: Reading) => r.place.at(-1)!.id

export function planIngest(readings: Reading[], existing: HeldRow[], opts: { autoPublish: boolean; today: string }): PlannedRow[] {
  // The same number twice in one batch: the last one wins.
  const incoming = new Map(readings.map((r) => [`${r.series}|${placeIdOf(r)}|${r.unit}|${r.at}`, r]))
  const held = new Map<string, HeldRow[]>()
  const lines = new Map<string, { at: string; value: number; next?: Reading }[]>()
  const line = (key: string) => lines.get(key) ?? lines.set(key, []).get(key)!
  for (const e of existing) {
    const group = `${e.seriesId}|${e.placeId}|${e.unit}`
    const key = `${group}|${e.at}`
    held.set(key, [...(held.get(key) ?? []), e])
    if (e.status === 'PUBLISHED' && !e.superseded && !incoming.has(key)) line(group).push({ at: e.at, value: e.value })
  }
  for (const r of incoming.values()) line(`${r.series}|${placeIdOf(r)}|${r.unit}`).push({ at: r.at, value: r.value, next: r })

  const out: PlannedRow[] = []
  for (const [group, points] of lines) {
    points.sort((a, b) => a.at.localeCompare(b.at))
    let last: { at: string; value: number } | null = null
    for (const p of points) {
      if (!p.next) {
        last = p
        continue
      }
      const before = held.get(`${group}|${p.at}`) ?? []
      const current = before.find((e) => e.status === 'PUBLISHED' && !e.superseded)
      if (current?.value === p.value) {
        last = p
        continue
      }
      const ratio = last && days(last.at, p.at) <= JUMP_DAYS ? p.value / last.value : 1
      const odd =
        p.at > opts.today ? 'Dated in the future'
        : ratio > JUMP || ratio < 1 / JUMP ? `Was ${last!.value} on ${last!.at}`
        : null
      if (!odd) last = p
      else if (current) last = current
      // Already waiting for, or refused by, a person: don't ask again every day.
      if (before.some((e) => e.status !== 'PUBLISHED' && e.value === p.value)) continue
      const reason = odd ?? (opts.autoPublish ? null : 'Waiting for review')
      out.push({
        seriesId: p.next.series, placeId: placeIdOf(p.next), unit: p.next.unit, at: p.at, value: p.value,
        revision: Math.max(-1, ...before.map((e) => e.revision)) + 1,
        status: reason ? 'HELD' : 'PUBLISHED', heldReason: reason, replaces: reason ? null : (current?.id ?? null),
      })
    }
  }
  return out
}
