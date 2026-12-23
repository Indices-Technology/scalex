import { z } from 'zod'
import { AppError } from '../types/errors'

/** A store's id on its market, e.g. its slug. */
export const storeRef = z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,49}$/, 'Use lower-case letters, digits or dashes')

/** A store's workspace id: its market, a dash, its ref. ponytail: capped at 40 characters; a store table if a market's refs outgrow it. */
export function storeTenant(market: string, ref: string) {
  const tenant = `${market}-${ref}`
  if (tenant.length > 40) throw new AppError('REF_TOO_LONG', `Store id too long for ${market}: ${ref}`, 400, 'ref')
  return tenant
}
