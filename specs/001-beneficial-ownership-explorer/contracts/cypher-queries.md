# Contract — Cypher query set

**Feature**: `001-beneficial-ownership-explorer`
**Location**: every string below lives in `lib/queries.ts` as an exported constant. Nowhere else.
**Source**: `docs/wexa-ai-draft.md` §8, amended by research R1 (numbering and params), R2 (Q1
projection), R3 (limits), R16 (search index and `isBidder` default), R19 (Q8 without a
cartesian product) and R20 (total ordering under every `LIMIT`).

This is a contract because the query set *is* the graded artifact. The README explains these
eight queries, the interview walks them, and Principle I exists so a reviewer opens one file.
Changing a query here without changing `lib/queries.ts` breaks the submission's own argument.

**Every query is parameterised.** No template literal ever builds a query string. Every
variable-length pattern is bounded `*1..6`. Every query carries a `LIMIT`, and every `LIMIT`
is paired with a **total** `ORDER BY` — an ordering with ties is a nondeterministic truncation,
which is how a validation scenario passes locally and fails in the demo (R20). Core openCypher
only — no APOC, no GDS, no `db.*` procedure.

---

## Q1 — Beneficial owners of a company

`Q1_BENEFICIAL_OWNERS` · params `{ companyId: string, threshold: number }` · cap 50 owners,
20 chains per owner

The centrepiece: multi-hop traversal, path arithmetic, cross-path aggregation.

```cypher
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
LIMIT 50
```

Five things to understand before modifying it:

- `relationships(path)` returns the edges in chain order, so `reduce` multiplies the chain.
- In the second `WITH`, `o` is not an aggregate, so it becomes the grouping key. Two rows for
  the same person collapse into one.
- `WHERE effective >= $threshold` filters **after** summing. Filtering before would hide
  exactly the pattern the app exists to find (FR-007, Principle V).
- `ORDER BY pathPercent DESC` sits *before* the aggregation on purpose: it is what makes
  `collect` emit chains largest-first, so `allPaths[0..20]` keeps the chains that matter.
- `effective` is summed over **every** chain, never over the sliced twenty. Slicing the
  payload must not change the arithmetic.

Paths are projected into plain maps rather than returned as raw `path` values, which would
serialise into driver-specific `Node` and `Relationship` objects. `nodes` is always one element
longer than `weights`.

**Amendments to `draft.md` §8**:

- Each element of `nodes` is a map carrying `id`, `name` and `kind` instead of a bare name
  (R2). `kind` drives the `User` / `Building2` glyph in the path breakdown and `id` makes owner
  rows and flags link to their subject (FR-023).
- `allPaths[0..20]` caps the chains carried per owner, and `pathCount` reports the true total
  (R3). `LIMIT 50` bounds rows; without the slice a single well-connected owner on the
  deep-offshore branch still returns an unbounded payload, which is the failure Principle V
  exists to prevent on a 256 MB instance. `pathCount` is also the "reached by N chains" figure
  Story 1 scenario 2 requires — deriving it from `paths.length` would under-report the moment
  the slice bites.
- `ORDER BY effective DESC, name` — a total ordering, so the 50-row cut is stable (R20).

---

## Q2 — Shared owners across several companies

`Q2_SHARED_OWNERS` · params `{ companyIds: string[], threshold: number }` · cap 10

The compare view. The "awkward in SQL" showcase.

```cypher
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
LIMIT 10
```

`LIMIT` lowered from 20 to 10 (R3, R6): the route issues one Q3 per returned row and the
connection pool is 10. `ORDER BY … , name` makes the cut total (R20).

**The route MUST pass a deduplicated `companyIds`.** `UNWIND` over `["c-a", "c-a"]` produces
two holdings for the same company, `size(holdings) >= 2` passes, and the view reports a
company as sharing control with itself. Deduplication is a validation rule on the request
(see `rest-api.md`), not a `WHERE` clause here — the query is allowed to trust its parameters.

---

## Q3 — Meeting point between the compared companies

`Q3_MEETING_POINT` · params `{ personId: string, companyIds: string[] }` · cap 5

Which intermediate entity sits on this person's paths to more than one target.

```cypher
MATCH path = (:Person {id: $personId})-[:OWNS*1..6]->(c:Company)
WHERE c.id IN $companyIds
UNWIND nodes(path) AS n
WITH DISTINCT n, c
WHERE n:Company AND NOT n.id IN $companyIds
WITH n, count(c) AS reach
WHERE reach >= 2
RETURN n.id AS id, n.name AS name, reach
ORDER BY reach DESC, name
LIMIT 5
```

Run once per shared owner returned by Q2, in parallel. The route takes the first row as
`meetingPoint` and `null` when there are none (R6).

**Amendments to `draft.md` §8**: `n.id` is projected so the meeting point links to its entity
(FR-023). `ORDER BY reach DESC, name` is a total ordering — the route reads row zero, so a tie
on `reach` without a tiebreak makes the named meeting point nondeterministic and V6's
"Meridian Asset Group" assertion flaky (R20). `WITH DISTINCT n, c` followed by `count(c)`
replaces `count(DISTINCT c)`: the same pairs are deduplicated once, before aggregating, rather
than the whole `UNWIND` cross-product being carried into the counter.

---

## Q4 — Sub-threshold aggregation flag

`Q4_SUB_THRESHOLD_AGGREGATION` · params `{ companyId: string, threshold: number }` · cap 20

Owners whose every individual path is below the threshold but whose total is above it. The most
interesting flag in the app, and the one that cannot be produced from any open register.

```cypher
MATCH path = (o:Person)-[:OWNS*1..6]->(:Company {id: $companyId})
WITH o, reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS p
WITH o, sum(p) AS total, max(p) AS largestSinglePath
WHERE total >= $threshold AND largestSinglePath < $threshold
RETURN o.id AS personId, o.name AS name, total, largestSinglePath
ORDER BY total DESC, name
LIMIT 20
```

`total` here is the same figure Q1 reports as `effective`, computed the same way over the same
unsliced path set. If the two ever disagree on a company page the slice in Q1 has leaked into
its arithmetic — that is the regression this pair is watching for.

**Amendments to `draft.md` §8**: `LIMIT 20` added (Principle V), `ORDER BY … , name` for a
total ordering (R20), and `o.id` projected as `personId` so the flag can link to the owner row
(FR-023).

---

## Q5 — Circular ownership flag

`Q5_CIRCULAR_OWNERSHIP` · params `{ companyId: string }` · cap 5

> **Amended 2026-08-05 against the live CognoDB instance (R25).** The form below is what
> `lib/queries.ts` ships. The form this contract originally specified —
> `MATCH path = (c:Company {id: $companyId})-[:OWNS*2..6]->(c)` with
> `WITH DISTINCT nodes(path) AS loop` — is correct Neo4j and returns **nothing at all** on
> CognoDB, for three separate reasons, all verified by probe. It is kept below the replacement
> because the difference is the single most interesting compatibility finding in the build.

```cypher
MATCH (c:Company {id: $companyId})-[rels:OWNS*1..5]->(:Company)-[:OWNS]->(c)
WITH DISTINCT [n IN nodes(rels) | n.name] + [c.name] AS cycle,
              [n IN nodes(rels) | n.id]   + [c.id]   AS cycleIds
RETURN cycle, cycleIds
ORDER BY size(cycle), cycleIds
LIMIT 5
```

Three CognoDB behaviours force this shape, and each was proved on throwaway `:Probe` nodes
before the seed existed:

1. **Variable-length expansion is node-unique, not relationship-unique.** A `*n..m` path may not
   revisit a node, so it can never return to its own start. R10's termination argument still
   holds — it holds *more* strongly, since node-uniqueness is stricter than
   relationship-isomorphism — but the loop becomes unreachable in one segment. Hence the bounded
   walk **away** from the subject plus one explicit closing hop. `*1..5` plus that hop is the
   original `*2..6` bound, unchanged.
2. **A `path` variable bound to a multi-segment pattern captures only the last segment**, so
   `nodes(path)` on the mixed pattern returns two nodes rather than the loop. A var-length
   *relationship* variable does bind to a Path over its own segment, which is why the loop is
   reconstructed as `nodes(rels) + [c]` rather than from `path`.
3. **`DISTINCT` does not collapse rows carrying equal lists of node values on CognoDB**, though
   it does collapse equal lists of strings. Taking `DISTINCT` over `nodes(path)` therefore left
   the duplicate row that two parallel `OWNS` edges produce; taking it over the id and name lists
   collapses it correctly.

Every other query in this contract uses a single variable-length segment, where `path`,
`nodes()`, `relationships()` and `reduce()` behave exactly as specified — all seven were verified
unchanged against CognoDB on the seeded dataset.

The loop is reported only when `$companyId` is itself **on** it. A company owned by an entity
that sits in a cycle elsewhere is not flagged; FR-021 says "circular ownership involving the
company", and widening this to "anywhere upstream" would flag most of the graph once one loop
exists.

**Amendments to `draft.md` §8**: `DISTINCT` on `nodes(path)` collapses the duplicate rows two
parallel `OWNS` edges between the same pair produce, and `ORDER BY size(cycle), cycleIds` makes
the five-row cut total — the shortest loop is the one worth naming (R20).

The sort key is `cycleIds`, not `cycle[1]`, and that is a consequence of the `DISTINCT` move
rather than a preference. Deduplicating on names collapsed two loops that share a name sequence;
deduplicating on nodes correctly keeps both — at which point a name-based `ORDER BY` can no longer
separate them and the `LIMIT 5` cut becomes nondeterministic, which is the defect R20 exists to
prevent. Ids are unique, so `size(cycle), cycleIds` is total. `size()` stays first because the
shortest loop is still the one worth naming. **Cypher orders lists element-wise, so `ORDER BY` on
`cycleIds` is well-defined — but confirm it on CognoDB rather than assuming it.** The second
`quickstart.md` Step 0 probe does exactly that, on six throwaway `:Probe` nodes and before any
seeding, because a list `ORDER BY` that turns out not to be stable here would make Q5's `LIMIT 5`
a coin flip and would be discovered late and expensively otherwise.

`cycleIds` is projected alongside `cycle` because **FR-023 requires every flag to lead the user
to the entity it concerns**, and a list of display names cannot be a link target. Two companies
with similar names are distinct nodes (spec edge case), so linking on a name would be wrong even
when it resolved. `DISTINCT` moves onto `nodes(path)` rather than the name list to keep the two
projections in step: the node list is what actually identifies a loop, and it collapses the same
parallel-edge duplicates the name list did. The two lists are positionally aligned — `cycle[i]`
is the name of `cycleIds[i]` — and the panel renders names while linking on ids.

---

## Q6 — Dormant shell shareholder flag

`Q6_DORMANT_SHAREHOLDER` · params `{ companyId: string }` · cap 10

```cypher
MATCH (:Company {id: $companyId})<-[o:OWNS]-(s:Company {status: 'dormant'})
RETURN s.id AS companyId,
       s.name AS name,
       s.jurisdiction AS jurisdiction,
       s.incorporated AS incorporated
ORDER BY o.percent DESC, name
LIMIT 10
```

**Amendments to `draft.md` §8**: `LIMIT 10` added with a total `ORDER BY` so the largest dormant
holder survives the cut (R20), and `s.id` projected so the flag links to the shareholder
(FR-023). Direct shareholders only — one hop, not `*1..6`. A dormant entity four levels up is
not a shareholder of this company.

---

## Q7 — Company search

`Q7_SEARCH_COMPANIES` · params `{ q: string }` · cap 20

```cypher
MATCH (c:Company)
WHERE c.nameLower CONTAINS toLower($q)
RETURN c.id AS id,
       c.name AS name,
       c.jurisdiction AS jurisdiction,
       coalesce(c.isBidder, false) AS isBidder
ORDER BY coalesce(c.isBidder, false) DESC, c.name
LIMIT 20
```

`isBidder DESC` puts the contract's bidders first (`false < true` in Cypher's ordering), which
is FR-001 and SC-013. The route rejects fragments shorter than two characters before this runs.

Also serves the not-found state's "nearest matches" (R7) — no ninth query.

**Amendments to `draft.md` §8**, both correctness rather than taste (R16):

- **`c.nameLower CONTAINS toLower($q)`, not `toLower(c.name) CONTAINS …`.** A function applied
  to the property makes the predicate unindexable, and a *range* index does not serve `CONTAINS`
  even without it — so the drafted form is a full label scan plus 3,000 `toLower` calls per
  keystroke on 0.5 vCPU, and `data-model.md`'s `company_name` index is never touched. The seed
  writes a denormalised `nameLower` and the schema declares a **`TEXT INDEX`** on it, which is
  the index kind that supports `CONTAINS`. `toLower($q)` stays — transforming the *parameter*
  costs one call and does not block the index.
- **`coalesce(c.isBidder, false)` on both the projection and the sort.** Neo4j orders nulls
  **first** under `DESC`. `isBidder` is set on the four bidders; if a single background company
  is written without the property, every one of them sorts above the bidders and FR-001 /
  SC-013 fail on the seeded dataset while passing on a hand-made test graph. The seed sets
  `isBidder: false` explicitly (`data-model.md` §1); `coalesce` is the second lock, because the
  cost of the belt is zero and the cost of the braces failing is the headline requirement.

---

## Q8 — Company detail

`Q8_COMPANY_DETAIL` · params `{ companyId: string }` · cap 1

```cypher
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
LIMIT 1
```

**Amendments to `draft.md` §8**:

- **The two `OPTIONAL MATCH`es aggregate one at a time (R19).** As drafted they sat side by side
  before a single `RETURN`, which is a cartesian product: a company with 5 directors and 10
  shareholders produced 50 rows, and `collect(DISTINCT …)` hid that in the output without
  removing the work. Collecting directors *before* expanding shareholders keeps it at one row
  throughout.
- **The empty-collection filter moved into Cypher.** `OPTIONAL MATCH` on both sides means a
  company with no directors still returns a row, and `collect` fills it with a single
  `{name: null, role: null}`. `[x IN ds WHERE x.name IS NOT NULL]` is a core list comprehension
  and deletes the carve-out the earlier draft needed — `lib/mappers.ts` now has **no** exception
  to Principle IV's "mappers MUST NOT filter", so the rule can be stated without a footnote.
- **`REGISTERED_IN` is traversed (R17).** `Jurisdiction.name` and `isOffshore` were seeded and
  read by nothing, which is dead data under Principle III. Q8 is where they earn their place:
  the facts panel renders "KY — Cayman Islands (offshore)" instead of a bare code, which is the
  same fact FR-025 already asks for, better said. `OPTIONAL` because the background generator is
  not required to register every filler company.
- `LIMIT 1` and `coalesce(c.isBidder, false)` added — see Q7 for why the `coalesce` is not
  decoration.

---

## `PING`

`PING` · no params. `RETURN 1 AS ok`. Used by the SCAFFOLD §11 connectivity check.

---

## Verification obligation

Per Principle V and `draft.md` §15, each query is run once **against CognoDB** — not only the
local Neo4j container — before the next one is written. The `draft.md` §5 probe runs against
CognoDB before any of these are authored (R15).
