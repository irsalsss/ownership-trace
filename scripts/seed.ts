/**
 * Seed entry point.
 *
 *   npm run seed          # constraints + core + background
 *   npm run seed:reset    # tear down first, then reseed
 *
 * Run via `tsx --env-file=.env.local`. The flag matters: Next loads .env.local
 * for the app automatically, but a standalone tsx process does not. Without it
 * every credential is `undefined` and the failure looks like a network problem
 * rather than a config one (SCAFFOLD §6).
 *
 * SCAFFOLD STATUS: wiring, argument handling and teardown are real. The three
 * seed stages are stubs — fill them in as scripts/seed/*.ts get authored.
 */

import { getDriver } from '../lib/neo4j'
import { CONSTRAINTS, INDEXES, RESET } from './seed/constraints'
import { COMPANIES, OWNERSHIP, PEOPLE } from './seed/core'
import { BACKGROUND_COMPANY_COUNT } from './seed/background'
import type { Driver } from 'neo4j-driver'

const reset = process.argv.includes('--reset')

async function run(driver: Driver, statements: string[], label: string) {
  if (statements.length === 0) {
    console.log(`  ${label}: nothing to run (unwritten)`)
    return
  }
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

async function main() {
  // Throws a message telling you to copy .env.example if credentials are absent.
  const driver = getDriver()

  try {
    await driver.verifyConnectivity()
    console.log('Connected.')

    if (reset) {
      console.log('Resetting…')
      await run(driver, RESET, 'reset')
    }

    console.log('Schema…')
    await run(driver, CONSTRAINTS, 'constraints')
    await run(driver, INDEXES, 'indexes')

    console.log('Core scenario…')
    if (COMPANIES.length === 0 && PEOPLE.length === 0 && OWNERSHIP.length === 0) {
      console.log('  scripts/seed/core.ts is empty — nothing planted')
    } else {
      throw new Error('core seed writer not implemented — see scripts/seed/core.ts')
    }

    console.log(`Background (${BACKGROUND_COMPANY_COUNT} companies)…`)
    console.log('  scripts/seed/background.ts is unwritten — skipped')

    console.log('Done.')
  } finally {
    await driver.close()
  }
}

main().catch((err: unknown) => {
  console.error(`\nSeed failed: ${err instanceof Error ? err.message : String(err)}`)
  process.exit(1)
})
