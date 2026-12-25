/**
 * Secrets at rest (social tokens): AES-256-GCM under SCALEX_TOKEN_KEY, 64 hex chars (32 bytes).
 * Make one with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 * Stored as `v1.<iv>.<tag>.<data>`, base64url, so a future key rotation can tell versions apart.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { AppError } from '../types/errors'

function key(): Buffer {
  const k = process.env.SCALEX_TOKEN_KEY
  if (!k || !/^[0-9a-fA-F]{64}$/.test(k)) throw new AppError('NOT_CONFIGURED', 'Connecting socials is not set up on this server', 503)
  return Buffer.from(k, 'hex')
}

export function seal(plain: string): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return ['v1', iv, c.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.')
}

/** Throws when the value was sealed under another key (or tampered with). */
export function unseal(sealed: string): string {
  const [v, iv, tag, data] = sealed.split('.')
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Not a sealed value')
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'))
  d.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8')
}
