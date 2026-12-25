import { describe, it, expect } from 'vitest'
import { seal, unseal } from '../seal'

describe('seal', () => {
  it('round-trips, and a value from another key or tampered with does not open', () => {
    process.env.SCALEX_TOKEN_KEY = 'a'.repeat(64)
    const s = seal('EAAB-page-token')
    expect(s.startsWith('v1.')).toBe(true)
    expect(unseal(s)).toBe('EAAB-page-token')
    expect(seal('x')).not.toBe(seal('x'))
    const parts = s.split('.')
    expect(() => unseal([...parts.slice(0, 3), 'AAAA'].join('.'))).toThrow()
    process.env.SCALEX_TOKEN_KEY = 'b'.repeat(64)
    expect(() => unseal(s)).toThrow()
  })

  it('refuses to work without a proper key', () => {
    process.env.SCALEX_TOKEN_KEY = 'short'
    expect(() => seal('x')).toThrow(/not set up/)
  })
})
