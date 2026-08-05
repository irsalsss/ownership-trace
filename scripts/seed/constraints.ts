/**
 * Constraint + index DDL. Run before any data is written.
 *
 * Uniqueness constraints double as indexes, so declaring them here is what makes
 * every `MATCH (c:Company {id: $id})` lookup a seek instead of a label scan.
 * `MERGE` without the constraint is a full scan, and on a 256 MB instance that
 * is felt on the first seed run rather than the hundredth.
 *
 * CognoDB compatibility — verified against the live instance 2026-08-05:
 *
 * - **`CREATE TEXT INDEX` is a syntax error** ("expected (, got IDENT"). Only
 *   `CREATE INDEX` (RANGE) and `CREATE FULLTEXT INDEX` parse. `data-model.md` §1
 *   and research R16 call for a TEXT index on `nameLower` because a range index
 *   cannot serve `CONTAINS`; CognoDB offers no such index kind, so the range
 *   index below is declared for the equality and prefix lookups it *can* serve
 *   and Q7's `CONTAINS` scan is accepted and measured instead of assumed. See
 *   the README compatibility note.
 * - `EXPLAIN` returns no plan rows on CognoDB, so index usage is evidenced by
 *   timing, not by reading a plan.
 */

export const CONSTRAINTS: string[] = [
  'CREATE CONSTRAINT company_id IF NOT EXISTS FOR (c:Company) REQUIRE c.id IS UNIQUE',
  'CREATE CONSTRAINT person_id IF NOT EXISTS FOR (p:Person) REQUIRE p.id IS UNIQUE',
  'CREATE CONSTRAINT jurisdiction_code IF NOT EXISTS FOR (j:Jurisdiction) REQUIRE j.code IS UNIQUE',
]

export const INDEXES: string[] = [
  'CREATE INDEX company_name_lower IF NOT EXISTS FOR (c:Company) ON (c.nameLower)',
]

/**
 * One teardown batch. `scripts/seed.ts` runs it in a loop until it deletes
 * nothing, because a single `MATCH (n) DETACH DELETE n` over ~4,200 nodes is one
 * write buffer on a 256 MB instance — an OOM in the one command whose job is
 * getting back to a clean state.
 *
 * `data-model.md` §1 specifies `CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF
 * 1000 ROWS`; CognoDB rejects that syntax ("expected a procedure name or '{'
 * after CALL"), so the batching moves into the script. Same batch size, same
 * guarantee, one round trip per batch.
 */
export const RESET_BATCH =
  'MATCH (n) WITH n LIMIT 1000 DETACH DELETE n RETURN count(*) AS deleted'
