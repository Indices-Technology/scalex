import { describe, it, expect } from 'vitest'
import { destination, fillCaption, isBot, newCode, visitorRef } from '../links'

describe('tracked links', () => {
  it('mints codes the market accepts as a source', () => {
    for (let i = 0; i < 50; i++) expect(newCode()).toMatch(/^[A-Za-z0-9_-]{4,32}$/)
  })

  it('sends people on with the code, keeping the page query', () => {
    expect(destination('https://shop.test/product/gown?colour=red', 'abc123')).toBe('https://shop.test/product/gown?colour=red&src=abc123')
  })

  it('puts the link where the caption asks, or at the end', () => {
    expect(fillCaption('Shop it here {link} today', 'https://s.test/l/x', ['abaya', '#Lagos Style'])).toBe('Shop it here https://s.test/l/x today\n\n#abaya #LagosStyle')
    expect(fillCaption('New in', 'https://s.test/l/x')).toBe('New in\n\nhttps://s.test/l/x')
  })

  it('does not count previews and scanners as people', () => {
    const chrome = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'
    expect(isBot(chrome, '102.89.1.4')).toBe(false)
    expect(isBot('facebookexternalhit/1.1', '102.89.1.4')).toBe(true)
    expect(isBot(chrome, '57.141.2.9')).toBe(true)
    expect(isBot(chrome, '2a03:2880:f0::1')).toBe(true)
    expect(isBot('', '102.89.1.4')).toBe(true)
  })

  it('gives one visitor one id per day', () => {
    const a = visitorRef('1.2.3.4', 'ua', 's', '2026-12-26')
    expect(visitorRef('1.2.3.4', 'ua', 's', '2026-12-26')).toBe(a)
    expect(visitorRef('1.2.3.4', 'ua', 's', '2026-12-27')).not.toBe(a)
  })
})
