import { describe, it, expect } from 'vitest'
import { inflationStories } from '../stories'
import { CARD_SHAPES, drawCard } from '../storyCard'

const fonts = ['Medium', 'ExtraBold'].map((n) => `layers/analytics/server/fonts/Archivo-${n}.ttf`)
const states = Array.from({ length: 37 }, (_, i) => ({ slug: `s${i}`, name: 'Akwa Ibom', food: 9 + i / 2, all: 10 }))
const numbers = { at: '2026-11-01', food: { rate: 17.94, before: 14.2 }, all: { rate: 13.92, before: 17.33 }, foodMonth: 0.12, states }

describe('story pictures', () => {
  it('draws every story in both shapes at the promised size', async () => {
    const stories = inflationStories('ng', numbers)
    expect(stories).toHaveLength(6)
    for (const s of stories) {
      expect(s.bars).toHaveLength(2)
      for (const shape of ['post', 'link'] as const) {
        const png = await drawCard(s, 'Source: NBS', { shape, site: 'example.com/a', accent: '#D1452F' }, fonts)
        expect([png.toString('latin1', 1, 4), png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(['PNG', CARD_SHAPES[shape].w, CARD_SHAPES[shape].h])
      }
    }
  }, 30_000)

  it('draws no bars for a fall, and survives odd characters', async () => {
    const stories = inflationStories('ng', { ...numbers, food: { rate: -3, before: 5 }, all: { rate: -2, before: 5 }, foodMonth: -2 })
    expect(stories.some((x) => x.bars === null)).toBe(true)
    expect(stories.flatMap((x) => x.bars ?? []).every((b) => b.value > 0)).toBe(true)
    const s = stories.find((x) => x.bars === null)
    expect((await drawCard({ ...s!, title: 'A & B <b> "c"' }, 'S', { shape: 'post' }, fonts)).length).toBeGreaterThan(1000)
  })
})
