// One-off: save MarketX's profile and create Grandeur's store workspace from scripts/profiles/*.json.
// Validates with ScaleX's own schemas, then writes in one transaction. Safe to rerun (upserts).
import 'dotenv/config'
import pg from 'pg'
import { readFileSync } from 'node:fs'
import { profileSchema } from '../layers/core/server/utils/businessProfile'
import { businessModelSchema } from '../layers/core/server/utils/businessModel'
import { autonomySchema } from '../layers/core/server/utils/autonomy'

const read = (f: string) => JSON.parse(readFileSync(`scripts/profiles/${f}.json`, 'utf8'))
const mx = profileSchema.parse(read('marketx'))
const g = read('grandeur-store')
const gProfile = profileSchema.parse(g.profile)
const gModel = businessModelSchema.parse(g.model)
const gAuto = autonomySchema.parse(g.autonomy)

const c = new pg.Client({ connectionString: process.env.DIRECT_URL })
await c.connect()
try {
  await c.query('begin')
  const a = await c.query('update "Business" set profile = $1, "updatedAt" = now() where tenant = $2', [mx, 'marketx'])
  if (a.rowCount !== 1) throw new Error('marketx business not found')
  await c.query(
    `insert into "Business" (tenant, name, model, excluded, profile, autonomy, parent, "createdAt", "updatedAt")
     values ($1, $2, $3, '{}', $4, $5, $6, now(), now())
     on conflict (tenant) do update set name = $2, model = $3, profile = $4, autonomy = $5, parent = $6, "updatedAt" = now()`,
    [g.tenant, g.name, gModel, gProfile, gAuto, g.parent],
  )
  await c.query('commit')
  console.log((await c.query('select tenant, name, parent, profile is not null as has_profile, autonomy from "Business" order by "createdAt"')).rows)
} catch (e) {
  await c.query('rollback')
  throw e
} finally {
  await c.end()
}
