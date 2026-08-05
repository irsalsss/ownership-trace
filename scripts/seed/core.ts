/**
 * The hand-written scenario. This file is the story.
 *
 * Every pattern the demo relies on lives here and nowhere else. Generated filler
 * (background.ts) never touches any node below — mixing the two would make the
 * planted patterns impossible to find, and the planted patterns *are* the demo
 * (SCAFFOLD §5).
 *
 * Nine patterns, in the order `data-model.md` §2 lists them:
 *
 *   1. Two chains to one person        Robert Chen → 39.9% of Cascadia
 *   2. Shared controller, two bidders  Robert Chen also holds 29.12% of Summit Ridge
 *   3. Sub-threshold aggregation       Diane Okafor, three chains of 9%, total 27%
 *   4. Circular ownership              Orion → Vega → Lyra → Orion
 *   5. Deep offshore chain             Yusuf Rahman, six hops through KY/VG/SG
 *   6. Control without ownership       Marcus Webb, director of three, owner of none
 *   7. Dormant shell shareholder       Kestrel Nominees Ltd, BVI, dormant
 *   8. Just under the line             Nina Alvarez at 24.2% of Harborline
 *   9. Clean company                   Delta Civil Works, two individuals, no flags
 *
 * Every `percent` is a **0–1 fraction**. Storing 80 rather than 0.8 makes the
 * chain product 264000 instead of 0.264.
 */

import { BIDDERS } from '../../lib/bidders'

export interface SeedJurisdiction {
  code: string
  name: string
  isOffshore: boolean
}

export interface SeedCompany {
  id: string
  name: string
  jurisdiction: string
  incorporated: number
  status: 'active' | 'dormant'
  isBidder: boolean
}

export interface SeedPerson {
  id: string
  name: string
  nationality: string
}

/** `from` owns `percent` (0–1) of `to`. `from` may be a person or a company. */
export interface SeedOwnership {
  from: string
  to: string
  percent: number
  since: number
}

export interface SeedDirectorship {
  person: string
  company: string
  role: string
  since: number
}

// ---------------------------------------------------------------------------
// Jurisdictions. isOffshore is written on every one, never left absent to mean
// false — Q8 reads it and Neo4j sorts nulls first (data-model.md §1 invariants).
// ---------------------------------------------------------------------------

export const JURISDICTIONS: SeedJurisdiction[] = [
  { code: 'DE', name: 'Delaware, United States', isOffshore: false },
  { code: 'WA', name: 'Washington, United States', isOffshore: false },
  { code: 'NV', name: 'Nevada, United States', isOffshore: false },
  { code: 'OR', name: 'Oregon, United States', isOffshore: false },
  { code: 'NY', name: 'New York, United States', isOffshore: false },
  { code: 'IL', name: 'Illinois, United States', isOffshore: false },
  { code: 'TX', name: 'Texas, United States', isOffshore: false },
  { code: 'KY', name: 'Cayman Islands', isOffshore: true },
  { code: 'VG', name: 'British Virgin Islands', isOffshore: true },
  { code: 'SG', name: 'Singapore', isOffshore: true },
]

// ---------------------------------------------------------------------------
// The four bidders for the Metro Transit Authority contract. Their ids, names
// and jurisdictions come from lib/bidders.ts, which the landing chips and the
// compare picker also read — one definition, seed and UI both downstream (R18).
// ---------------------------------------------------------------------------

const INCORPORATED: Record<string, number> = {
  'c-cascadia': 2016,
  'c-harborline': 2011,
  'c-summit-ridge': 2014,
  'c-delta': 2009,
}

const BIDDER_COMPANIES: SeedCompany[] = BIDDERS.map(bidder => ({
  id: bidder.id,
  name: bidder.name,
  jurisdiction: bidder.jurisdiction,
  incorporated: INCORPORATED[bidder.id],
  status: 'active',
  isBidder: true,
}))

// ---------------------------------------------------------------------------
// Everything that holds a stake in one of them, directly or through a chain.
// ---------------------------------------------------------------------------

const HOLDING_COMPANIES: SeedCompany[] = [
  // Pattern 1 & 2 — the Meridian structure behind Cascadia and Summit Ridge.
  { id: 'c-meridian', name: 'Meridian Asset Group', jurisdiction: 'NY', incorporated: 2004, status: 'active', isBidder: false },
  { id: 'c-pacific', name: 'Pacific Holdings LLC', jurisdiction: 'WA', incorporated: 2008, status: 'active', isBidder: false },
  { id: 'c-northgate', name: 'Northgate Equity Partners', jurisdiction: 'DE', incorporated: 2012, status: 'active', isBidder: false },
  { id: 'c-ridgeline', name: 'Ridgeline Capital', jurisdiction: 'NY', incorporated: 2007, status: 'active', isBidder: false },
  { id: 'c-alpine-trust', name: 'Alpine Trust Company', jurisdiction: 'NV', incorporated: 2010, status: 'active', isBidder: false },

  // Pattern 3 & 7 — the three small holders behind Harborline. Kestrel is the
  // dormant shell: no directors, incorporated in the BVI, still on the register.
  { id: 'c-alder', name: 'Alder Trust Holdings', jurisdiction: 'DE', incorporated: 2015, status: 'active', isBidder: false },
  { id: 'c-kestrel', name: 'Kestrel Nominees Ltd', jurisdiction: 'VG', incorporated: 2021, status: 'dormant', isBidder: false },
  { id: 'c-foxglove', name: 'Foxglove Partners LLC', jurisdiction: 'NV', incorporated: 2018, status: 'active', isBidder: false },

  // Pattern 8 — sits just under the 25% line through a single intermediate.
  { id: 'c-brookvale', name: 'Brookvale Partners', jurisdiction: 'IL', incorporated: 2013, status: 'active', isBidder: false },

  // Pattern 4 — the loop. Nobody owns Orion except Elena Vasquez and Lyra.
  { id: 'c-orion', name: 'Orion Ventures', jurisdiction: 'DE', incorporated: 2005, status: 'active', isBidder: false },
  { id: 'c-vega', name: 'Vega Holdings', jurisdiction: 'NV', incorporated: 2006, status: 'active', isBidder: false },
  { id: 'c-lyra', name: 'Lyra Capital', jurisdiction: 'DE', incorporated: 2006, status: 'active', isBidder: false },

  // Pattern 5 — six hops from a person to an operating company, through three
  // offshore jurisdictions. Depth is not hard-coded anywhere; this proves it.
  { id: 'c-palm-nominees', name: 'Palm Cay Nominees Ltd', jurisdiction: 'KY', incorporated: 2017, status: 'active', isBidder: false },
  { id: 'c-coral-spv', name: 'Coral Reef SPV Ltd', jurisdiction: 'VG', incorporated: 2017, status: 'active', isBidder: false },
  { id: 'c-straits-capital', name: 'Straits Capital Pte Ltd', jurisdiction: 'SG', incorporated: 2018, status: 'active', isBidder: false },
  { id: 'c-eastwind', name: 'Eastwind Holdings Pte Ltd', jurisdiction: 'SG', incorporated: 2018, status: 'active', isBidder: false },
  { id: 'c-lantern-spv', name: 'Lantern Cay SPV Ltd', jurisdiction: 'KY', incorporated: 2019, status: 'active', isBidder: false },
  { id: 'c-brightline', name: 'Brightline Operating Co', jurisdiction: 'DE', incorporated: 2019, status: 'active', isBidder: false },
]

export const COMPANIES: SeedCompany[] = [...BIDDER_COMPANIES, ...HOLDING_COMPANIES]

// ---------------------------------------------------------------------------
// People. Owners first, then the directors who own nothing.
// ---------------------------------------------------------------------------

export const PEOPLE: SeedPerson[] = [
  { id: 'p-robert-chen', name: 'Robert Chen', nationality: 'US' },
  { id: 'p-laura-kim', name: 'Laura Kim', nationality: 'US' },
  { id: 'p-sofia-marin', name: 'Sofia Marin', nationality: 'ES' },
  { id: 'p-james-holloway', name: 'James Holloway', nationality: 'GB' },
  { id: 'p-diane-okafor', name: 'Diane Okafor', nationality: 'NG' },
  { id: 'p-nina-alvarez', name: 'Nina Alvarez', nationality: 'MX' },
  { id: 'p-grace-liu', name: 'Grace Liu', nationality: 'SG' },
  { id: 'p-derek-shaw', name: 'Derek Shaw', nationality: 'US' },
  { id: 'p-elena-vasquez', name: 'Elena Vasquez', nationality: 'US' },
  { id: 'p-yusuf-rahman', name: 'Yusuf Rahman', nationality: 'MY' },
  { id: 'p-anita-price', name: 'Anita Price', nationality: 'US' },
  { id: 'p-marcus-oyelaran', name: 'Marcus Oyelaran', nationality: 'US' },

  // Pattern 6 — control without ownership. Marcus Webb directs three companies
  // and appears in no owner list anywhere.
  { id: 'p-marcus-webb', name: 'Marcus Webb', nationality: 'US' },
  { id: 'p-priya-raman', name: 'Priya Raman', nationality: 'IN' },
  { id: 'p-tomas-ferreira', name: 'Tomás Ferreira', nationality: 'PT' },
  { id: 'p-helen-brandt', name: 'Helen Brandt', nationality: 'DE' },
  { id: 'p-owen-traill', name: 'Owen Traill', nationality: 'IE' },
  { id: 'p-sara-lindqvist', name: 'Sara Lindqvist', nationality: 'SE' },
]

// ---------------------------------------------------------------------------
// Ownership. The arithmetic every screen is graded on is written out beside
// each group, so a wrong number here is visible without running the query.
// ---------------------------------------------------------------------------

export const OWNERSHIP: SeedOwnership[] = [
  // Pattern 1 — Robert Chen reaches Cascadia two ways.
  //   0.80 × 0.60 × 0.55 = 0.264
  //   0.45 × 0.30        = 0.135
  //                total = 0.399
  { from: 'p-robert-chen', to: 'c-meridian', percent: 0.8, since: 2004 },
  { from: 'c-meridian', to: 'c-pacific', percent: 0.6, since: 2009 },
  { from: 'c-pacific', to: 'c-cascadia', percent: 0.55, since: 2016 },
  { from: 'p-robert-chen', to: 'c-northgate', percent: 0.45, since: 2012 },
  { from: 'c-northgate', to: 'c-cascadia', percent: 0.3, since: 2016 },

  // Pattern 2 — the same person, the same first hop, a different bidder.
  //   0.80 × 0.70 × 0.52 = 0.2912, and Meridian is where the two chains meet.
  { from: 'c-meridian', to: 'c-ridgeline', percent: 0.7, since: 2007 },
  { from: 'c-ridgeline', to: 'c-summit-ridge', percent: 0.52, since: 2014 },

  // Minority holders around that structure. None of them clear 25% of a bidder,
  // so they are what the threshold slider reveals rather than what it hides.
  { from: 'p-laura-kim', to: 'c-meridian', percent: 0.2, since: 2004 },
  { from: 'p-sofia-marin', to: 'c-pacific', percent: 0.15, since: 2011 },
  { from: 'p-james-holloway', to: 'c-cascadia', percent: 0.12, since: 2018 },
  { from: 'p-derek-shaw', to: 'c-summit-ridge', percent: 0.2, since: 2014 },

  // Grace Liu reaches Summit Ridge at 0.90 × 0.28 = 0.252 — over the line, but
  // only just, and through a single holding company.
  { from: 'p-grace-liu', to: 'c-alpine-trust', percent: 0.9, since: 2010 },
  { from: 'c-alpine-trust', to: 'c-summit-ridge', percent: 0.28, since: 2015 },

  // Pattern 3 — three chains, each 0.50 × 0.18 = 0.09, total 0.27.
  // Every individual chain is below the 25% line; the total is not. This is the
  // pattern no open register reports and the reason Q4 exists.
  { from: 'p-diane-okafor', to: 'c-alder', percent: 0.5, since: 2015 },
  { from: 'c-alder', to: 'c-harborline', percent: 0.18, since: 2016 },
  { from: 'p-diane-okafor', to: 'c-kestrel', percent: 0.5, since: 2021 },
  { from: 'c-kestrel', to: 'c-harborline', percent: 0.18, since: 2021 },
  { from: 'p-diane-okafor', to: 'c-foxglove', percent: 0.5, since: 2018 },
  { from: 'c-foxglove', to: 'c-harborline', percent: 0.18, since: 2018 },

  // Pattern 8 — 0.55 × 0.44 = 0.242. Invisible at 25%, visible at 10%.
  { from: 'p-nina-alvarez', to: 'c-brookvale', percent: 0.55, since: 2013 },
  { from: 'c-brookvale', to: 'c-harborline', percent: 0.44, since: 2014 },

  // Pattern 9 — Delta Civil Works. Two people, two edges, nothing else.
  { from: 'p-anita-price', to: 'c-delta', percent: 0.6, since: 2009 },
  { from: 'p-marcus-oyelaran', to: 'c-delta', percent: 0.4, since: 2009 },

  // Pattern 4 — the loop. Traversal has to terminate on this, not hang.
  { from: 'p-elena-vasquez', to: 'c-orion', percent: 0.65, since: 2005 },
  { from: 'c-orion', to: 'c-vega', percent: 0.4, since: 2006 },
  { from: 'c-vega', to: 'c-lyra', percent: 0.35, since: 2006 },
  { from: 'c-lyra', to: 'c-orion', percent: 0.3, since: 2007 },

  // Pattern 5 — six hops, three offshore jurisdictions.
  //   0.90 × 0.85 × 0.80 × 0.75 × 0.95 × 0.70 = 0.305235
  { from: 'p-yusuf-rahman', to: 'c-palm-nominees', percent: 0.9, since: 2017 },
  { from: 'c-palm-nominees', to: 'c-coral-spv', percent: 0.85, since: 2017 },
  { from: 'c-coral-spv', to: 'c-straits-capital', percent: 0.8, since: 2018 },
  { from: 'c-straits-capital', to: 'c-eastwind', percent: 0.75, since: 2018 },
  { from: 'c-eastwind', to: 'c-lantern-spv', percent: 0.95, since: 2019 },
  { from: 'c-lantern-spv', to: 'c-brightline', percent: 0.7, since: 2019 },
]

// ---------------------------------------------------------------------------
// Directorships. Pattern 6 is the point of this block: Marcus Webb sits on three
// boards and owns nothing, so he is invisible to every ownership query and
// obvious in the register facts.
// ---------------------------------------------------------------------------

export const DIRECTORSHIPS: SeedDirectorship[] = [
  { person: 'p-marcus-webb', company: 'c-cascadia', role: 'Director', since: 2016 },
  { person: 'p-marcus-webb', company: 'c-summit-ridge', role: 'Director', since: 2015 },
  { person: 'p-marcus-webb', company: 'c-ridgeline', role: 'Chair', since: 2011 },

  { person: 'p-priya-raman', company: 'c-cascadia', role: 'Chair', since: 2019 },
  { person: 'p-tomas-ferreira', company: 'c-harborline', role: 'Director', since: 2012 },
  { person: 'p-helen-brandt', company: 'c-harborline', role: 'Chair', since: 2017 },
  { person: 'p-owen-traill', company: 'c-summit-ridge', role: 'Director', since: 2018 },
  { person: 'p-anita-price', company: 'c-delta', role: 'Director', since: 2009 },
  { person: 'p-marcus-oyelaran', company: 'c-delta', role: 'Chair', since: 2009 },
  { person: 'p-elena-vasquez', company: 'c-orion', role: 'Director', since: 2005 },
  { person: 'p-sara-lindqvist', company: 'c-brightline', role: 'Director', since: 2019 },

  // Kestrel Nominees Ltd deliberately has none. A dormant shell with no board is
  // what the flag is describing.
]
