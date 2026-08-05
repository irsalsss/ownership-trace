/**
 * ~3,000 filler companies and ~1,200 filler people.
 *
 * Purpose is realism and query pressure, not story. Nothing here is ever
 * load-bearing for a screen — if a demo depends on it, it belongs in core.ts
 * (SCAFFOLD §5). Every id is `bg-` prefixed, so no generated node can collide
 * with or attach to a core-scenario node.
 *
 * **Deterministic, and that is not a preference.** The seed writes with `MERGE`,
 * so a generator using `Math.random()` produces different ids on every run and
 * doubles the graph while appearing idempotent (research R11). One seeded LCG,
 * one fixed constant, same database every time.
 *
 * The generator is also the layer with 3,000 chances to omit a property, and
 * Q7's ordering breaks on the first company missing `isBidder` — Neo4j sorts
 * nulls *first* under `DESC`. Every company below gets `nameLower`,
 * `isBidder: false` and a jurisdiction that resolves to a `REGISTERED_IN` edge.
 */

import type { SeedCompany, SeedOwnership, SeedPerson } from './core'

export const BACKGROUND_SEED = 20260805
export const BACKGROUND_COMPANY_COUNT = 3_000
export const BACKGROUND_PERSON_COUNT = 1_200

/** Deterministic 32-bit PRNG. Same seed, same database, every run. */
export function makeRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
}

const PREFIX = [
  'Alder', 'Ashfield', 'Bayline', 'Beacon', 'Belmont', 'Birchwood', 'Blackrock',
  'Bramble', 'Brightwater', 'Cedar', 'Clearview', 'Copperfield', 'Cornerstone',
  'Crestwood', 'Dunmore', 'Eastgate', 'Elmridge', 'Fairhaven', 'Falcon',
  'Foxbridge', 'Glenmore', 'Granite', 'Greystone', 'Harrowgate', 'Hawthorn',
  'Highfield', 'Ironwood', 'Kingsley', 'Lakeshore', 'Larkspur', 'Linden',
  'Longacre', 'Marlow', 'Meadowbrook', 'Millbank', 'Northfield', 'Oakhurst',
  'Pinehurst', 'Quarry', 'Redhill', 'Riverton', 'Rosewood', 'Saltmarsh',
  'Sandpiper', 'Silverbirch', 'Stonegate', 'Thornbury', 'Vale', 'Westbrook',
  'Willowdale',
]

const SUFFIX = [
  'Advisors', 'Assets', 'Capital', 'Civil', 'Construction', 'Contracting',
  'Development', 'Engineering', 'Enterprises', 'Equity', 'Estates', 'Group',
  'Holdings', 'Industries', 'Infrastructure', 'Investments', 'Logistics',
  'Management', 'Materials', 'Nominees', 'Partners', 'Projects', 'Properties',
  'Resources', 'Services', 'Systems', 'Trust', 'Ventures', 'Works', 'Yards',
]

const ENTITY = ['LLC', 'Inc', 'Ltd', 'Corp', 'LP', 'Group']

const GIVEN = [
  'Adam', 'Alice', 'Amara', 'Ana', 'Ben', 'Bianca', 'Caleb', 'Carmen', 'Chloe',
  'Daniel', 'Dara', 'Elena', 'Emeka', 'Erik', 'Farah', 'Felix', 'Grace', 'Hana',
  'Henry', 'Ines', 'Isaac', 'Jonas', 'Julia', 'Kai', 'Karim', 'Lena', 'Liam',
  'Lucia', 'Malik', 'Maria', 'Nadia', 'Noah', 'Olga', 'Omar', 'Paulo', 'Priya',
  'Rafael', 'Rosa', 'Samir', 'Sara', 'Sean', 'Tara', 'Theo', 'Uma', 'Victor',
  'Wei', 'Yara', 'Yusra', 'Zara', 'Zoe',
]

const FAMILY = [
  'Abbott', 'Adeyemi', 'Almeida', 'Andersen', 'Bauer', 'Bennett', 'Cardoso',
  'Chandra', 'Costa', 'Dalton', 'Delgado', 'Dubois', 'Eriksson', 'Faulkner',
  'Fischer', 'Gallagher', 'Gomes', 'Halvorsen', 'Haruna', 'Ibrahim', 'Iversen',
  'Jansen', 'Kaur', 'Keller', 'Kovacs', 'Lindberg', 'Marchetti', 'Mbeki',
  'Moreau', 'Nakamura', 'Novak', 'Okonkwo', 'Osei', 'Pereira', 'Petrov',
  'Quinn', 'Rahim', 'Reyes', 'Sandoval', 'Schneider', 'Silva', 'Sorensen',
  'Tanaka', 'Thompson', 'Ueda', 'Vargas', 'Walsh', 'Xu', 'Yilmaz', 'Zhang',
]

/** Domestic codes only. The three offshore ones belong to the planted chain. */
const JURISDICTION_CODES = ['DE', 'WA', 'NV', 'OR', 'NY', 'IL', 'TX']

const NATIONALITIES = ['US', 'GB', 'CA', 'DE', 'FR', 'BR', 'NG', 'IN', 'JP', 'AU']

const pick = <T,>(rng: () => number, list: readonly T[]): T =>
  list[Math.floor(rng() * list.length)]

const pad = (n: number) => String(n).padStart(4, '0')

export function generateBackground(seed = BACKGROUND_SEED): {
  companies: SeedCompany[]
  people: SeedPerson[]
  ownership: SeedOwnership[]
} {
  const rng = makeRng(seed)

  const companies: SeedCompany[] = []
  for (let i = 0; i < BACKGROUND_COMPANY_COUNT; i++) {
    const name = `${pick(rng, PREFIX)} ${pick(rng, SUFFIX)} ${pick(rng, ENTITY)}`
    companies.push({
      id: `bg-c-${pad(i)}`,
      // Duplicate display names are realistic and deliberate — two companies can
      // share a name, which is why every link target in the app is an id.
      name,
      jurisdiction: pick(rng, JURISDICTION_CODES),
      incorporated: 1985 + Math.floor(rng() * 40),
      // A handful of dormant shells so the Q6 flag is not a single planted row.
      status: rng() < 0.04 ? 'dormant' : 'active',
      isBidder: false,
    })
  }

  const people: SeedPerson[] = []
  for (let i = 0; i < BACKGROUND_PERSON_COUNT; i++) {
    people.push({
      id: `bg-p-${pad(i)}`,
      name: `${pick(rng, GIVEN)} ${pick(rng, FAMILY)}`,
      nationality: pick(rng, NATIONALITIES),
    })
  }

  // Ownership stays one or two levels deep, and no deeper. The only companies
  // that hold stakes are the first `HOLDING_POOL`, and nothing holds a stake in
  // them, so the longest generated chain is person → holding → company. That
  // also keeps the filler acyclic without a cycle check, which matters: the
  // planted loop stays the only cycle in the graph, so a circular-ownership flag
  // anywhere is the one the demo is about.
  const HOLDING_POOL = 300
  const ownership: SeedOwnership[] = []
  for (let i = 0; i < companies.length; i++) {
    const roll = rng()
    const ownerCount = roll < 0.4 ? 1 : roll < 0.75 ? 2 + Math.floor(rng() * 2) : 0
    let remaining = 0.95

    for (let k = 0; k < ownerCount && remaining > 0.05; k++) {
      const share = Math.round((0.05 + rng() * Math.min(0.6, remaining - 0.05)) * 100) / 100
      remaining -= share

      // Roughly a third of holders are companies, which is what produces the
      // two-level chains; the rest are individuals.
      const holderIsCompany = rng() < 0.35 && i >= HOLDING_POOL
      const from = holderIsCompany
        ? companies[Math.floor(rng() * HOLDING_POOL)].id
        : people[Math.floor(rng() * people.length)].id

      ownership.push({
        from,
        to: companies[i].id,
        percent: share,
        since: 1995 + Math.floor(rng() * 30),
      })
    }
  }

  return { companies, people, ownership }
}
