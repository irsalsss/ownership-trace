/**
 * The `LIMIT` on each query, restated for the views that have to disclose a
 * truncated result (FR-009).
 *
 * A view can only say "showing the first N" if it knows N, and four components
 * were each carrying their own copy of a number they could not see. The worst of
 * them summed three independent caps into one test, which only fired when all
 * three maxed out at once — twenty truncated flags with no loop and no dormant
 * shareholder disclosed nothing at all.
 *
 * **Its own module rather than `lib/queries.ts` on purpose.** Three of the four
 * consumers are client components, and importing the query module to reach one
 * number would ship every Cypher string in the application into the browser
 * bundle. The queries are a server-side artifact and stay one.
 *
 * These are **not** interpolated into the Cypher — the house rule in
 * `lib/queries.ts` holds, no template literal builds a query string. Changing a
 * cap means editing the `LIMIT` and this table together, which is why every entry
 * names the query it mirrors.
 */
export const QUERY_LIMITS = {
  /** Q1 — owners returned per company. */
  OWNERS: 50,
  /** Q1 — chains carried per owner, inside the row. */
  PATHS_PER_OWNER: 20,
  /** Q2 — shared controllers across the compared companies. */
  SHARED_OWNERS: 10,
  /** Q4 — sub-threshold-aggregation flags. */
  SUB_THRESHOLD_FLAGS: 20,
  /** Q5 — circular-ownership flags. */
  CIRCULAR_FLAGS: 5,
  /** Q6 — dormant-shareholder flags. */
  DORMANT_FLAGS: 10,
  /** Q7 — search hits. */
  SEARCH: 20,
} as const
