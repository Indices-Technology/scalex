import { describe, it, expect } from 'vitest'
import { autonomySchema, levelFor } from '../autonomy'

describe('autonomy', () => {
  it('defaults every kind to suggest, including unreadable settings', () => {
    expect(levelFor({}, 'post')).toBe('suggest')
    expect(levelFor(null, 'listing')).toBe('suggest')
    expect(levelFor({ post: 'yolo' }, 'post')).toBe('suggest')
  })

  it('reads a set level', () => {
    expect(levelFor({ listing: 'auto', post: 'off' }, 'listing')).toBe('auto')
    expect(levelFor({ listing: 'auto', post: 'off' }, 'post')).toBe('off')
  })

  it('refuses unknown levels when saving', () => {
    expect(autonomySchema.safeParse({ post: 'always' }).success).toBe(false)
  })
})
