/**
 * Constraint + index DDL. Run before any data is written.
 *
 * Uniqueness constraints double as indexes in Neo4j, so declaring them here is
 * what makes the Q7 search and every `MATCH (c:Company {id: $id})` lookup
 * O(1) instead of a label scan.
 *
 * SCAFFOLD STATUS: statement list is a placeholder. Reconcile against the data
 * model in docs/wexa-ai-draft.md §5 before the first seed run, and verify each
 * statement against CognoDB (§9) — a managed instance may reject syntax that
 * local Neo4j 5 accepts.
 */

export const CONSTRAINTS: string[] = [
  // 'CREATE CONSTRAINT company_id IF NOT EXISTS FOR (c:Company) REQUIRE c.id IS UNIQUE',
  // 'CREATE CONSTRAINT person_id  IF NOT EXISTS FOR (p:Person)  REQUIRE p.id IS UNIQUE',
]

export const INDEXES: string[] = [
  // 'CREATE INDEX company_name IF NOT EXISTS FOR (c:Company) ON (c.name)',
]

/** Everything the --reset flag tears down, in dependency order. */
export const RESET: string[] = [
  // 'MATCH (n) DETACH DELETE n',
]
