/**
 * Seed entry point.
 *
 *   npm run seed          # constraints + core + background
 *   npm run seed:reset    # tear down first, then reseed
 *
 * Run via `tsx --env-file-if-exists=.env.local`. The flag matters: Next loads
 * .env.local for the app automatically, but a standalone tsx process does not.
 * Without it every credential is `undefined` and the failure looks like a
 * network problem rather than a config one (SCAFFOLD §6).
 *
 * Everything is written with `MERGE`, nodes before relationships, in `UNWIND`
 * batches. Re-running leaves the node and relationship counts unchanged
 * (SC-010) — that is only true because `scripts/seed/background.ts` generates
 * from a fixed seed rather than from `Math.random()` (research R11).
 *
 * `executeWrite` lives here and nowhere else. `lib/neo4j.ts` exports `read()`
 * alone, which is what keeps the application read-only (FR-031).
 */

import type { Driver, Session } from 'neo4j-driver'
import { getDriver } from '../lib/neo4j'
import { CONSTRAINTS, INDEXES, RESET_BATCH } from './seed/constraints'
import {
  COMPANIES,
  DIRECTORSHIPS,
  JURISDICTIONS,
  OWNERSHIP,
  PEOPLE,
  type SeedCompany,
  type SeedOwnership,
  type SeedPerson,
} from './seed/core'
import { generateBackground } from './seed/background'

const reset = process.argv.includes('--reset')
const BATCH_SIZE = 500

const chunk = <T,>(rows: readonly T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size))
  return out
}

async function writeBatched(
  session: Session,
  query: string,
  rows: readonly unknown[],
  label: string
) {
  for (const batch of chunk(rows, BATCH_SIZE)) {
    await session.executeWrite(tx => tx.run(query, { batch }))
  }
  console.log(`  ${label}: ${rows.length}`)
}

const MERGE_JURISDICTIONS = `
UNWIND $batch AS row
MERGE (j:Jurisdiction {code: row.code})
SET j.name = row.name, j.isOffshore = row.isOffshore`

// nameLower is denormalised here because Q7 searches it and a function applied
// to the property would make the predicate unindexable (research R16).
const MERGE_COMPANIES = `
UNWIND $batch AS row
MERGE (c:Company {id: row.id})
SET c.name = row.name,
    c.nameLower = toLower(row.name),
    c.jurisdiction = row.jurisdiction,
    c.incorporated = row.incorporated,
    c.status = row.status,
    c.isBidder = row.isBidder`

const MERGE_PEOPLE = `
UNWIND $batch AS row
MERGE (p:Person {id: row.id})
SET p.name = row.name, p.nationality = row.nationality`

const MERGE_REGISTERED_IN = `
UNWIND $batch AS row
MATCH (c:Company {id: row.id})
MATCH (j:Jurisdiction {code: row.jurisdiction})
MERGE (c)-[:REGISTERED_IN]->(j)`

// percent is a 0–1 fraction. Seeding 80 instead of 0.8 makes the chain product
// 264000 rather than 0.264 (data-model.md §1 invariants).
//
// Two statements rather than one `MATCH (from {id: row.from})`, because an
// unlabelled match cannot use the uniqueness constraint's index and would scan
// every node in the graph once per row.
const mergeOwns = (fromLabel: 'Person' | 'Company') => `
UNWIND $batch AS row
MATCH (from:${fromLabel} {id: row.from})
MATCH (to:Company {id: row.to})
MERGE (from)-[o:OWNS]->(to)
SET o.percent = row.percent, o.since = row.since`

const MERGE_DIRECTOR_OF = `
UNWIND $batch AS row
MATCH (p:Person {id: row.person})
MATCH (c:Company {id: row.company})
MERGE (p)-[d:DIRECTOR_OF]->(c)
SET d.role = row.role, d.since = row.since`

async function runDdl(driver: Driver, statements: string[], label: string) {
  const session = driver.session()
  try {
    for (const statement of statements) {
      await session.executeWrite(tx => tx.run(statement))
    }
    console.log(`  ${label}: ${statements.length} statement(s)`)
  } finally {
    await session.close()
  }
}

/**
 * Batched teardown. `data-model.md` §1 specifies `CALL … IN TRANSACTIONS OF 1000
 * ROWS`; CognoDB rejects that syntax, so the loop lives here instead. Either way
 * the point is the same: ~4,200 nodes and their relationships in one write
 * buffer is an OOM risk on a 256 MB instance, in the one command whose job is
 * getting back to a clean state.
 */
async function tearDown(driver: Driver) {
  const session = driver.session()
  let total = 0
  try {
    for (;;) {
      const res = await session.run(RESET_BATCH)
      const deleted = (res.records[0]?.get('deleted') as number) ?? 0
      total += deleted
      if (deleted === 0) break
    }
  } finally {
    await session.close()
  }
  console.log(`  reset: ${total} node(s) deleted`)
}

const registrations = (companies: SeedCompany[]) =>
  companies.map(c => ({ id: c.id, jurisdiction: c.jurisdiction }))

async function main() {
  // Throws a message telling you to copy .env.example if credentials are absent.
  const driver = getDriver()

  try {
    await driver.verifyConnectivity()
    console.log('Connected.')

    if (reset) {
      console.log('Resetting…')
      await tearDown(driver)
    }

    console.log('Schema…')
    await runDdl(driver, CONSTRAINTS, 'constraints')
    await runDdl(driver, INDEXES, 'indexes')

    const background = generateBackground()
    const companies: SeedCompany[] = [...COMPANIES, ...background.companies]
    const people: SeedPerson[] = [...PEOPLE, ...background.people]
    const ownership: SeedOwnership[] = [...OWNERSHIP, ...background.ownership]

    const session = driver.session()
    try {
      console.log('Nodes…')
      await writeBatched(session, MERGE_JURISDICTIONS, JURISDICTIONS, 'jurisdictions')
      await writeBatched(session, MERGE_COMPANIES, companies, 'companies')
      await writeBatched(session, MERGE_PEOPLE, people, 'people')

      const personIds = new Set(people.map(p => p.id))
      const ownedByPerson = ownership.filter(o => personIds.has(o.from))
      const ownedByCompany = ownership.filter(o => !personIds.has(o.from))

      console.log('Relationships…')
      await writeBatched(session, MERGE_REGISTERED_IN, registrations(companies), 'registered_in')
      await writeBatched(session, mergeOwns('Person'), ownedByPerson, 'owns (person)')
      await writeBatched(session, mergeOwns('Company'), ownedByCompany, 'owns (company)')
      await writeBatched(session, MERGE_DIRECTOR_OF, DIRECTORSHIPS, 'director_of')
    } finally {
      await session.close()
    }

    console.log('Done.')
  } finally {
    await driver.close()
  }
}

main().catch((err: unknown) => {
  console.error(`\nSeed failed: ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
