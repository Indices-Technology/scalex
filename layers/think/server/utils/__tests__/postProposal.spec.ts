import { describe, it, expect } from 'vitest'
import { checkPost, postSystem, type PostInput, type PostProposal } from '../postProposal'
import { profileSchema } from '../../../../core/server/utils/businessProfile'
import { parseRss } from '../../../../sources/server/utils/news'

const profile = profileSchema.parse({
  about: 'A Nigerian marketplace where buyers pay through escrow.',
  speaksAs: 'Posts go out on the business page.',
  country: 'ng',
  currency: 'ngn',
})
const input: PostInput = {
  business: { name: 'Shop', profile },
  product: { ref: '1', title: 'Abaya gown, ADR 529', description: '', price: 35000, currency: 'NGN', storeName: 'Grandeur', shipsFrom: 'Ibadan', imageUrls: ['a', 'b'] },
  city: 'Lagos',
  delivery: 'Delivery to Lagos with GIG, priced at checkout',
  headlines: [{ title: 'Gas price rises', link: 'https://x/1', source: 'Punch' }],
  occasions: [{ name: 'Christmas', note: '' }],
}
const post = (caption: string, extra: Partial<PostProposal> = {}): PostProposal => ({
  hook: { kind: 'none', ref: '', why: '' },
  caption,
  photo: 0,
  hashtags: [],
  claims: [],
  confidence: 'high',
  ...extra,
})

describe('checkPost', () => {
  it('passes an honest post', () => {
    expect(checkPost(input, post('Owambe this weekend?\nAbaya gown, ₦35,000. Pay safely with escrow.\n{link}'))).toEqual([])
  })

  it('catches invented money, promises and pressure', () => {
    const p = checkPost(input, post('Now ₦30,000, 20% off! Delivered in 2 days. Only 3 left. Call 08031234567 — HURRY'))
    expect(p).toEqual(
      expect.arrayContaining(['no product link', 'em dash', 'shouting (!!! or ALL CAPS)', 'amount other than the price ₦35,000', 'delivery promise', 'discount claim', 'scarcity claim', 'phone number']),
    )
  })

  it('only accepts hooks it was given', () => {
    expect(checkPost(input, post('{link}', { hook: { kind: 'news', ref: 'https://elsewhere', why: '' } }))).toContain('news hook not from the given headlines')
    expect(checkPost(input, post('{link}', { hook: { kind: 'occasion', ref: 'Christmas', why: '' } }))).toEqual([])
  })
})

describe('parseRss', () => {
  it('reads CDATA titles and entities', () => {
    const xml = '<item><title><![CDATA[Fuel &#8211; price &amp; queues]]></title><link>https://p/1</link><pubDate>Fri, 13 Nov 2026 10:00:00 +0100</pubDate></item>'
    expect(parseRss(xml, 'Punch')).toEqual([{ title: 'Fuel - price & queues', link: 'https://p/1', source: 'Punch', published: '2026-11-13T09:00:00.000Z' }])
  })
})

describe('any business', () => {
  const bakery = profileSchema.parse({
    about: 'A bakery in Austin that bakes to order.',
    speaksAs: 'Posts go out on the bakery page, in the owner voice.',
    voice: 'Warm and short.',
    country: 'US',
    currency: 'USD',
    rules: ['Never mention gluten-free'],
  })
  const usd: PostInput = { ...input, business: { name: 'Crumb', profile: bakery }, product: { ...input.product, price: 42, currency: 'USD' } }

  it('builds the prompt from the profile, not from code', () => {
    const sys = postSystem(usd.business)
    expect(sys).toContain('social posts for Crumb')
    expect(sys).toContain('Warm and short.')
    expect(sys).toContain('- Never mention gluten-free')
    expect(sys).toContain('$35,000')
    expect(sys).not.toMatch(/naira|Nigerian|escrow/i)
  })

  it('checks prices and phones in any currency and country', () => {
    expect(checkPost(usd, post('Cake for Sunday? $42.\n{link}'))).toEqual([])
    expect(checkPost({ ...usd, product: { ...usd.product, price: 4200 } }, post('Now $3,900\n{link}'))).toContain('amount other than the price $4,200')
    expect(checkPost(usd, post('Call +1 (415) 555-0100\n{link}'))).toContain('phone number')
  })
})
