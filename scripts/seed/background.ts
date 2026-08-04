/**
 * Generator for ~3,000 filler companies.
 *
 * Purpose is realism and query pressure, not story. Nothing here should ever
 * be load-bearing for a screen — if a demo depends on it, it belongs in
 * core.ts instead (SCAFFOLD §5).
 *
 * Generation must be deterministic (seeded PRNG, no Math.random) so a reseed
 * produces the same database and screenshots stay valid.
 *
 * SCAFFOLD STATUS: unwritten. Decide the count and shape against the query
 * cost you measure in docs/wexa-ai-draft.md §8.
 */

import type { SeedCompany, SeedOwnership } from './core'

export const BACKGROUND_COMPANY_COUNT = 3_000

/** Deterministic 32-bit PRNG. Same seed, same database, every run. */
export function makeRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0
    return state / 0x1_0000_0000
  }
}

export function generateBackground(_seed = 1): {
  companies: SeedCompany[]
  ownership: SeedOwnership[]
} {
  throw new Error('generateBackground not implemented — see docs/wexa-ai-draft.md §5')
}
