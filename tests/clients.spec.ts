import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { describe, it, expect } from 'vitest'

// "Clients, not couplings" (docs/ARCHITECTURE.md §1a, docs/PLAN.md §3): ScaleX serves any business,
// so a client's name may appear only in its adapter folder, `layers/<layer>/server/adapters/`.
// Add a client here when it gets an adapter.
const CLIENTS = ['marketx']

const LAYERS = resolve(__dirname, '..', 'layers')

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return ['node_modules', '__tests__', 'adapters'].includes(name) ? [] : files(p)
    return /\.(ts|vue)$/.test(name) && !/\.spec\.ts$/.test(name) ? [p] : []
  })
}

describe('client names', () => {
  it('appear only in adapters', () => {
    const pattern = new RegExp(CLIENTS.join('|'), 'i')
    const found = files(LAYERS)
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => (pattern.test(line) ? `${relative(LAYERS, f).split(sep).join('/')}:${i + 1}  ${line.trim()}` : null)),
      )
      .filter(Boolean)
    expect(found).toEqual([])
  })
})
