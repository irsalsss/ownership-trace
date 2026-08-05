/**
 * Every Cypher string in the application lives here. Nothing else.
 *
 * This is the highest-value structural rule in the repo (SCAFFOLD §5): when a
 * reviewer asks to see the queries, you open one file. Route handlers import
 * from here and never inline Cypher.
 *
 * Query numbering (Q1–Q8) matches `docs/wexa-ai-draft.md` §8. Keep the numbers —
 * they are the shared vocabulary between the documents and the interview.
 *
 * The strings below are taken from
 * `specs/001-beneficial-ownership-explorer/contracts/cypher-queries.md`, not from
 * `docs/wexa-ai-draft.md` §8, which is wrong in five places (research R16, R19,
 * R3, R20). Q5 additionally departs from the contract, for a reason recorded on
 * the constant itself.
 *
 * House rules, all load-bearing on a 256 MB instance:
 *   - every query is parameterised; no template literal builds a query string
 *   - every variable-length pattern is bounded
 *   - every query carries a LIMIT, and every LIMIT is paired with a **total**
 *     ORDER BY, because an ordering with ties is a nondeterministic truncation
 *   - core openCypher only: no APOC, no GDS, no db.* procedure
 *
 * Every `LIMIT` below is mirrored in `lib/limits.ts`, which is what the views
 * read to disclose a truncated result (FR-009). Change one and change the other.
 * The mirror lives in its own module because the components that need it run on
 * the client, and this file is a server-side artifact that stays one.
 */

/**
 * Q1 — Beneficial owners of a company at a given threshold.
 *
 * Params: `{ companyId: string, threshold: number }`, threshold a 0–1 fraction.
 * Caps: 50 owners, 20 chains per owner.
 *
 * The centrepiece: multi-hop traversal, path arithmetic, cross-path aggregation.
 * This one query is FR-005 through FR-008 and FR-010.
 *
 *   - `relationships(path)` returns the edges in chain order, so `reduce`
 *     multiplies the chain.
 *   - In the second `WITH`, `o` is not an aggregate, so it becomes the grouping
 *     key and two rows for the same person collapse into one.
 *   - `WHERE effective >= $threshold` filters **after** summing. Filtering before
 *     would hide exactly the pattern the app exists to find.
 *   - `ORDER BY pathPercent DESC` sits before the aggregation on purpose: it is
 *     what makes `collect` emit chains largest-first, so `allPaths[0..20]` keeps
 *     the chains that matter.
 *   - `effective` is summed over **every** chain, never over the sliced twenty.
 *     Slicing the payload must not change the arithmetic.
 */
export const Q1_BENEFICIAL_OWNERS = `
MATCH path = (o:Person)-[:OWNS*1..6]->(:Company {id: $companyId})
WITH o,
     path,
     reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS pathPercent
ORDER BY pathPercent DESC
WITH o,
     sum(pathPercent) AS effective,
     collect({
       percent: pathPercent,
       nodes:   [n IN nodes(path)         | {id: n.id, name: n.name, kind: labels(n)[0]}],
       weights: [r IN relationships(path) | r.percent]
     }) AS allPaths
WHERE effective >= $threshold
RETURN o.id            AS id,
       o.name          AS name,
       effective,
       size(allPaths)  AS pathCount,
       allPaths[0..20] AS paths
ORDER BY effective DESC, name
LIMIT 50`

/**
 * Q2 — Owners shared between two or more of the compared companies.
 *
 * Params: `{ companyIds: string[], threshold: number }`. Cap 10.
 *
 * The "awkward in SQL" showcase. `LIMIT` is 10 rather than 20 because the route
 * issues one Q3 per returned row and the connection pool is 10 (R3, R6). The
 * route no longer runs those ten at once — it runs four at a time, so one
 * comparison cannot hold the whole pool while a second request waits it out.
 *
 * **The route MUST pass a deduplicated `companyIds`.** `UNWIND` over
 * `["c-a", "c-a"]` produces two holdings for one company, clears
 * `size(holdings) >= 2`, and reports a company as sharing control with itself.
 * That is a request validation rule, not a `WHERE` clause here — the query is
 * allowed to trust its parameters.
 */
export const Q2_SHARED_OWNERS = `
UNWIND $companyIds AS cid
MATCH path = (o:Person)-[:OWNS*1..6]->(c:Company {id: cid})
WITH o, c,
     reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS pathPercent
WITH o, c, sum(pathPercent) AS effective
WHERE effective >= $threshold
WITH o, collect({companyId: c.id, companyName: c.name, effective: effective}) AS holdings
WHERE size(holdings) >= 2
RETURN o.id AS id, o.name AS name, holdings
ORDER BY size(holdings) DESC, name
LIMIT 10`

/**
 * Q3 — Where this person's chains to the compared companies meet.
 *
 * Params: `{ personId: string, companyIds: string[] }`. Cap 5.
 *
 * Run once per shared owner returned by Q2, four at a time. The route takes the
 * first row as `meetingPoint` and `null` when there are none — so the `ORDER BY
 * reach DESC, name` tiebreak is what stops the named meeting point changing
 * between two runs on unchanged data (R20).
 */
export const Q3_MEETING_POINT = `
MATCH path = (:Person {id: $personId})-[:OWNS*1..6]->(c:Company)
WHERE c.id IN $companyIds
UNWIND nodes(path) AS n
WITH DISTINCT n, c
WHERE n:Company AND NOT n.id IN $companyIds
WITH n, count(c) AS reach
WHERE reach >= 2
RETURN n.id AS id, n.name AS name, reach
ORDER BY reach DESC, name
LIMIT 5`

/**
 * Q4 — Sub-threshold aggregation flag.
 *
 * Params: `{ companyId: string, threshold: number }`. Cap 20.
 *
 * Owners whose every individual chain is below the threshold but whose total is
 * above it. The most interesting flag in the app, and the one that cannot be
 * produced from any open register.
 *
 * `total` is the same figure Q1 reports as `effective`, computed the same way
 * over the same unsliced path set. If the two ever disagree on a company page,
 * Q1's 20-chain slice has leaked into its arithmetic.
 */
export const Q4_SUB_THRESHOLD_AGGREGATION = `
MATCH path = (o:Person)-[:OWNS*1..6]->(:Company {id: $companyId})
WITH o, reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS p
WITH o, sum(p) AS total, max(p) AS largestSinglePath
WHERE total >= $threshold AND largestSinglePath < $threshold
RETURN o.id AS personId, o.name AS name, total, largestSinglePath
ORDER BY total DESC, name
LIMIT 20`

/**
 * Q5 — Circular ownership flag.
 *
 * Params: `{ companyId: string }`. Cap 5. Takes no threshold — a cycle is
 * structural, not proportional.
 *
 * **This query departs from `contracts/cypher-queries.md`, and the reason is
 * CognoDB rather than preference.** The contract writes the loop as a single
 * variable-length pattern returning to its start:
 *
 *     MATCH path = (c:Company {id: $companyId})-[:OWNS*2..6]->(c)
 *
 * On CognoDB that returns **nothing, ever**. Two behaviours differ from the
 * Neo4j semantics the contract assumes, both verified against the live instance
 * on 2026-08-05 and both recorded in the README:
 *
 *   1. Variable-length expansion is **node-unique**, not relationship-unique. A
 *      var-length path may not revisit a node, so it can never return to the one
 *      it started from. (Termination is therefore *more* strongly guaranteed
 *      than research R10 argues, not less — but the loop becomes unreachable.)
 *   2. A `path` variable bound to a **multi-segment** pattern captures only the
 *      last segment, so `nodes(path)` on a mixed pattern returns two nodes
 *      rather than the whole loop. A var-length relationship variable, on the
 *      other hand, binds to a Path covering its own segment — which is what the
 *      form below exploits.
 *
 * So the loop is expressed as a bounded var-length walk **away** from the
 * subject, plus one explicit hop back to it. `nodes(rels)` is the walk, and
 * `+ [c]` closes the loop, which is why `cycle` repeats its first entity last
 * exactly as the contract's shape requires. `*1..5` plus the closing hop is the
 * contract's `*2..6` bound, unchanged.
 *
 * `DISTINCT` is taken over the **id and name lists** rather than over a list of
 * nodes: on CognoDB `DISTINCT` does not collapse two rows carrying equal lists
 * of node values, so the duplicate row that two parallel `OWNS` edges between
 * the same pair produce would survive. Over lists of strings it collapses
 * correctly — verified by the second `quickstart.md` Step 0 probe, which returns
 * the specified two rows in the specified order, stable across re-runs.
 *
 * The loop is reported only when `$companyId` is itself **on** it. A company
 * owned by an entity that sits in a cycle elsewhere is not flagged; FR-021 says
 * "circular ownership involving the company", and widening that to "anywhere
 * upstream" would flag most of the graph once one loop exists.
 *
 * `cycleIds` is projected alongside `cycle` because FR-023 requires every flag to
 * lead to the entity it concerns, and a list of display names is not a link
 * target — two companies can share a name, not an id. The two lists are
 * positionally aligned: `cycle[i]` is the name of `cycleIds[i]`.
 */
export const Q5_CIRCULAR_OWNERSHIP = `
MATCH (c:Company {id: $companyId})-[rels:OWNS*1..5]->(:Company)-[:OWNS]->(c)
WITH DISTINCT [n IN nodes(rels) | n.name] + [c.name] AS cycle,
              [n IN nodes(rels) | n.id]   + [c.id]   AS cycleIds
RETURN cycle, cycleIds
ORDER BY size(cycle), cycleIds
LIMIT 5`

/**
 * Q6 — Dormant shell shareholder flag.
 *
 * Params: `{ companyId: string }`. Cap 10.
 *
 * Direct shareholders only — one hop, not `*1..6`. A dormant entity four levels
 * up is not a shareholder of this company.
 */
export const Q6_DORMANT_SHAREHOLDER = `
MATCH (:Company {id: $companyId})<-[o:OWNS]-(s:Company {status: 'dormant'})
RETURN s.id AS companyId,
       s.name AS name,
       s.jurisdiction AS jurisdiction,
       s.incorporated AS incorporated
ORDER BY o.percent DESC, name
LIMIT 10`

/**
 * Q7 — Company search by name fragment.
 *
 * Params: `{ q: string }`. Cap 20. The route rejects fragments shorter than two
 * characters before this runs.
 *
 * Two details are correctness rather than taste (R16):
 *
 *   - **`c.nameLower CONTAINS toLower($q)`, not `toLower(c.name) CONTAINS …`.**
 *     A function applied to the property makes the predicate unindexable. The
 *     seed denormalises `nameLower`; transforming the *parameter* costs one call
 *     and blocks nothing.
 *   - **`coalesce(c.isBidder, false)` on both the projection and the sort.**
 *     Nulls sort **first** under `DESC`, so a single background company written
 *     without `isBidder` puts every one of them above the four bidders and FR-001
 *     fails on the seeded dataset while passing on a hand-made graph. The seed
 *     sets the property explicitly; this is the second lock.
 *
 * Also serves the not-found state's "nearest matches" (R7) — no ninth query.
 */
export const Q7_SEARCH_COMPANIES = `
MATCH (c:Company)
WHERE c.nameLower CONTAINS toLower($q)
RETURN c.id AS id,
       c.name AS name,
       c.jurisdiction AS jurisdiction,
       coalesce(c.isBidder, false) AS isBidder
ORDER BY coalesce(c.isBidder, false) DESC, c.name
LIMIT 20`

/**
 * Q8 — Company detail: facts, directors, direct shareholders.
 *
 * Params: `{ companyId: string }`. Cap 1.
 *
 *   - **The two `OPTIONAL MATCH`es aggregate one at a time (R19).** Side by side
 *     they are a cartesian product: 5 directors and 10 shareholders produce 50
 *     rows, and `collect(DISTINCT …)` hides that in the output without removing
 *     the work.
 *   - **The empty-collection filter lives in Cypher.** `OPTIONAL MATCH` means a
 *     company with no directors still returns a row and `collect` fills it with
 *     a single `{name: null, role: null}`. Filtering it here is what lets
 *     `lib/mappers.ts` have **no** exception to "mappers must not filter".
 *   - **`REGISTERED_IN` is traversed (R17)**, so the facts panel can render
 *     "KY — Cayman Islands (offshore)" rather than a bare code. `OPTIONAL`
 *     because the background generator is not required to register every filler.
 */
export const Q8_COMPANY_DETAIL = `
MATCH (c:Company {id: $companyId})
OPTIONAL MATCH (c)-[:REGISTERED_IN]->(j:Jurisdiction)
WITH c, j
OPTIONAL MATCH (c)<-[d:DIRECTOR_OF]-(dp:Person)
WITH c, j, collect({name: dp.name, role: d.role}) AS ds
OPTIONAL MATCH (c)<-[o:OWNS]-(sh)
WITH c, j, ds, collect({name: sh.name, percent: o.percent, kind: labels(sh)[0]}) AS shs
RETURN c.id AS id,
       c.name AS name,
       c.jurisdiction AS jurisdiction,
       j.name AS jurisdictionName,
       coalesce(j.isOffshore, false) AS isOffshore,
       c.incorporated AS incorporated,
       c.status AS status,
       coalesce(c.isBidder, false) AS isBidder,
       [x IN ds  WHERE x.name IS NOT NULL] AS directors,
       [x IN shs WHERE x.name IS NOT NULL] AS shareholders
LIMIT 1`

/** Connectivity probe. Used by the SCAFFOLD §11 definition-of-done check. */
export const PING = 'RETURN 1 AS ok'
