import { describe, it, expect } from 'vitest'
import { storeRef, storeTenant } from '../storeTenant'

describe('store workspaces', () => {
  it('are named market-ref', () => {
    expect(storeTenant('marketx', 'grandeur-store')).toBe('marketx-grandeur-store')
  })
  it('refuse ids too long or not slug-like', () => {
    expect(() => storeTenant('marketx', 'a'.repeat(40))).toThrow()
    expect(storeRef.safeParse('Grandeur Store').success).toBe(false)
    expect(storeRef.safeParse('../other').success).toBe(false)
  })
})
