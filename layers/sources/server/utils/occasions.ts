/**
 * Moments Nigerians shop for. Hand-kept: dates are public, and a wrong date in a post is worse
 * than a missing one, so moon-dependent dates say so.
 * ponytail: a dated list; move to a table when someone other than us edits it.
 */
export interface Occasion {
  name: string
  from: string
  to: string
  /** Who it matters to and what people buy. Goes to the post writer as context. */
  note: string
  cities?: string[]
}

export const OCCASIONS: Occasion[] = [
  { name: 'Black Friday', from: '2026-11-20', to: '2026-11-30', note: 'Online deal hunting, especially appliances and fashion. Only mention if the price really is a deal; never invent a discount.' },
  { name: 'Harmattan', from: '2026-11-25', to: '2027-02-15', note: 'Dry, dusty and cold mornings, very cold in Jos. People cook and stay in more; dust on everything.', cities: ['Jos', 'Abuja'] },
  { name: 'December weddings and owambe season', from: '2026-11-20', to: '2027-01-10', note: 'Peak season for weddings, owambe parties and aso ebi. Guests need outfits; families travel home.' },
  { name: 'Detty December', from: '2026-12-01', to: '2027-01-02', note: 'Lagos concerts, parties and visitors from abroad. Outfits for every outing.', cities: ['Lagos'] },
  { name: 'Christmas', from: '2026-12-10', to: '2026-12-26', note: 'Family gatherings, cooking for many people, gifts, church outfits, travel home.' },
  { name: 'New Year', from: '2026-12-27', to: '2027-01-03', note: 'Crossover service, new year outfits, family meals.' },
  { name: 'Ramadan (expected to start about 8 Feb 2027, moon-dependent)', from: '2027-01-20', to: '2027-03-09', note: 'Modest dress for daily prayers and iftar visits; abaya demand rises, strongly in the North and Abuja. Say "this Ramadan", never a date.', cities: ['Abuja'] },
  { name: 'Eid al-Fitr (expected about 9-10 Mar 2027, moon-dependent)', from: '2027-02-20', to: '2027-03-11', note: 'New outfits for Sallah day, family visits. Say "for Sallah", never a date.' },
]

/** Occasions running now or starting within `days`, optionally for one city. */
export function upcomingOccasions(now = new Date(), days = 30, city?: string): Occasion[] {
  const today = now.toISOString().slice(0, 10)
  const horizon = new Date(now.getTime() + days * 864e5).toISOString().slice(0, 10)
  return OCCASIONS.filter((o) => o.to >= today && o.from <= horizon && (!city || !o.cities || o.cities.includes(city)))
}
