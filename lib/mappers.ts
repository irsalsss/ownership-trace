/**
 * Neo4j record → domain type. The only place that knows what a driver record
 * looks like.
 *
 * `disableLosslessIntegers: true` is set on the driver (lib/neo4j.ts), so
 * integers arrive as plain numbers here, not `{low, high}` objects. If you ever
 * see a `{low, high}` in this file, that flag has been lost.
 *
 * SCAFFOLD STATUS: each mapper below is a slot. Fill it in when its query
 * (lib/queries.ts) is written, and reconcile lib/types.ts against the real
 * projection at the same time.
 */

import type {
  BeneficialOwner,
  Company,
  CompanySummary,
  ComparisonResult,
  Flag,
} from '@/lib/types'

type Row = Record<string, unknown>

const unmapped = (name: string): never => {
  throw new Error(`${name} not implemented — see docs/wexa-ai-draft.md §8`)
}

/** Q1 row → BeneficialOwner (including its nested paths). */
export function toBeneficialOwner(_row: Row): BeneficialOwner {
  return unmapped('toBeneficialOwner')
}

/** Q8 row → Company. */
export function toCompany(_row: Row): Company {
  return unmapped('toCompany')
}

/** Q7 row → CompanySummary. */
export function toCompanySummary(_row: Row): CompanySummary {
  return unmapped('toCompanySummary')
}

/** Q4/Q5/Q6 row → Flag. The `kind` is set by the caller, not the row. */
export function toFlag(_row: Row): Flag {
  return unmapped('toFlag')
}

/** Q2 + Q3 rows → ComparisonResult. */
export function toComparisonResult(_facts: Row[], _shared: Row[]): ComparisonResult {
  return unmapped('toComparisonResult')
}
