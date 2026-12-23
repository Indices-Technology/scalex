import { describe, it, expect } from 'vitest'
import { isTeam, safeNext } from '../eigen'

describe('sign-in helpers', () => {
  it('only sends people back to a path on this site', () => {
    expect(safeNext('/growth?b=marketx-grandeur-store&tab=plays')).toBe('/growth?b=marketx-grandeur-store&tab=plays')
    for (const bad of ['//evil.com', '/\\evil.com', 'https://evil.com', 'growth', '/a b', undefined, 3]) expect(safeNext(bad)).toBe('/growth')
  })

  it('reads the team list from SCALEX_TEAM_SUBS', () => {
    process.env.SCALEX_TEAM_SUBS = ' a1, b2 ,'
    expect(isTeam('b2')).toBe(true)
    expect(isTeam('c3')).toBe(false)
    expect(isTeam('')).toBe(false)
  })
})
