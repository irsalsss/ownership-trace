/**
 * Every Cypher string in the application lives here. Nothing else.
 *
 * This is the highest-value structural rule in the repo (SCAFFOLD §5): when a
 * reviewer asks to see the queries, you open one file. Route handlers import
 * from here and never inline Cypher.
 *
 * Query numbering (Q1–Q8) matches `docs/wexa-ai-draft.md` §8. Keep the numbers
 * — they are the shared vocabulary between the two documents and the interview.
 *
 * SCAFFOLD STATUS: bodies are unwritten. Each constant below is a named slot
 * with its parameters documented. Fill them in one at a time and, per §9, run
 * each one against CognoDB (not just local Neo4j) before moving to the next.
 */

const TODO = (q: string) =>
  `// TODO(${q}): unwritten — see docs/wexa-ai-draft.md §8\nRETURN 1 AS unimplemented`

/**
 * Q1 — Beneficial owners of a company at a given threshold.
 *
 * Params: `{ id: string, threshold: number }` where threshold is a 0–1 fraction.
 * Returns one row per owner with their aggregated effective share and the
 * individual paths that produced it.
 *
 * This is the core query. It is variable-length path arithmetic — the reason
 * SCAFFOLD §1 rules out an OGM.
 */
export const Q1_BENEFICIAL_OWNERS = TODO('Q1_BENEFICIAL_OWNERS')

/**
 * Q2 — Owners shared between two or more companies.
 *
 * Params: `{ ids: string[], threshold: number }`.
 */
export const Q2_SHARED_OWNERS = TODO('Q2_SHARED_OWNERS')

/**
 * Q3 — Comparison companies' own facts, fetched in one round trip alongside Q2.
 *
 * Params: `{ ids: string[] }`.
 */
export const Q3_COMPARE_FACTS = TODO('Q3_COMPARE_FACTS')

/**
 * Q4 — Circular ownership detection.
 *
 * Params: `{ id: string }`.
 */
export const Q4_CIRCULAR_OWNERSHIP = TODO('Q4_CIRCULAR_OWNERSHIP')

/**
 * Q5 — Owners shared with unrelated entities (shared-owner flag).
 *
 * Params: `{ id: string, threshold: number }`.
 */
export const Q5_SHARED_OWNER_FLAG = TODO('Q5_SHARED_OWNER_FLAG')

/**
 * Q6 — Opaque chains: ownership routes that dead-end without reaching a Person.
 *
 * Params: `{ id: string, threshold: number }`.
 */
export const Q6_OPAQUE_CHAIN = TODO('Q6_OPAQUE_CHAIN')

/**
 * Q7 — Company search by name fragment.
 *
 * Params: `{ q: string, limit: number }`.
 */
export const Q7_SEARCH_COMPANIES = TODO('Q7_SEARCH_COMPANIES')

/**
 * Q8 — Single company detail (facts only; owners come from Q1).
 *
 * Params: `{ id: string }`.
 */
export const Q8_COMPANY_DETAIL = TODO('Q8_COMPANY_DETAIL')

/** Connectivity probe. Used by the §11 definition-of-done check. */
export const PING = 'RETURN 1 AS ok'
