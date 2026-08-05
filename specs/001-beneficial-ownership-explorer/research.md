# Phase 0 Research — Beneficial Ownership Explorer

**Feature**: `001-beneficial-ownership-explorer`
**Date**: 2026-08-05
**Inputs**: `spec.md`, `.specify/memory/constitution.md` v1.0.0, `docs/wexa-ai-draft.md`,
`docs/wexa-ai-SCAFFOLD.md`, current scaffold on `main` (commit `fd3a5d5`).

Most of the stack is already locked by the constitution and SCAFFOLD §1–§2, so this document
does not re-decide it. What follows are the questions the spec raises that the governing
documents do **not** answer, plus the places where the existing scaffold contradicts them and
has to be reconciled before implementation starts.

---

## R1. Query numbering must be reset to `draft.md` §8

**Decision**: Renumber `lib/queries.ts` to match `docs/wexa-ai-draft.md` §8 exactly:

| Const | Purpose | Params |
|---|---|---|
| `Q1_BENEFICIAL_OWNERS` | Owners of one company, aggregated across paths | `$companyId`, `$threshold` |
| `Q2_SHARED_OWNERS` | People controlling ≥2 of the selected companies | `$companyIds`, `$threshold` |
| `Q3_MEETING_POINT` | Intermediate entity on paths to >1 target | `$personId`, `$companyIds` |
| `Q4_SUB_THRESHOLD_AGGREGATION` | Total ≥ threshold, every single path below it | `$companyId`, `$threshold` |
| `Q5_CIRCULAR_OWNERSHIP` | Ownership loop through the company | `$companyId` |
| `Q6_DORMANT_SHAREHOLDER` | Dormant company holding shares directly | `$companyId` |
| `Q7_SEARCH_COMPANIES` | Name-fragment search, bidders first | `$q` |
| `Q8_COMPANY_DETAIL` | Facts, directors, direct shareholders | `$companyId` |

**Rationale**: the scaffold stub currently names Q3 `Q3_COMPARE_FACTS`, Q4
`Q4_CIRCULAR_OWNERSHIP`, Q5 `Q5_SHARED_OWNER_FLAG` and Q6 `Q6_OPAQUE_CHAIN`. None of those
match §8, and two of them (`Q5_SHARED_OWNER_FLAG`, `Q6_OPAQUE_CHAIN`) describe flags the spec
does not ask for while omitting the two it does (FR-020 sub-threshold aggregation, FR-022
dormant shareholder). Constitution Principle I fixes the numbering as shared vocabulary with
the README and the interview; a mismatch would make the walkthrough contradict the document
it cites.

**Alternatives rejected**: keeping the stub numbers and correcting `draft.md` — the draft is a
governing document under Governance §3 and the stub is scaffolding, so the stub is the thing
that is wrong.

**Also reconciles**: parameter names. The queries keep `draft.md`'s `$companyId` /
`$companyIds` / `$personId` verbatim rather than the stubs' `id` / `ids`, so the Cypher pasted
into the README is character-identical to the Cypher in the repo. Route handlers pass the
renamed params.

---

## R2. Q1 projects node maps, not parallel name arrays

**Decision**: extend the `draft.md` §8 Q1 projection so each path element carries its id, name
and label:

```cypher
collect({
  percent: pathPercent,
  nodes:   [n IN nodes(path) | {id: n.id, name: n.name, kind: labels(n)[0]}],
  weights: [r IN relationships(path) | r.percent]
}) AS paths
```

**Rationale**: two independent requirements need more than `n.name`.

- SCAFFOLD §7 makes `User` vs `Building2` in the path breakdown a meaning-carrying glyph
  ("the one place icons genuinely earn their space"), which needs `kind` per element.
- FR-023 requires every flag to lead the user to the entity it concerns, and the owner rows
  link to companies, which needs `id`.

Building the map inside Cypher rather than zipping three parallel arrays in TypeScript keeps
`lib/mappers.ts` a pure shape assertion, which Principle IV requires ("mappers convert shapes.
They MUST NOT filter, sort, or compute"). `labels(n)[0]` is core openCypher, no plugin, and
adds no traversal.

**Alternatives rejected**:
- Inferring kind by position (element 0 is the `Person`, the rest are `Company`). True today
  because `OWNS` only ever targets a `Company`, but it encodes a schema invariant in the view
  layer, and FR-010 explicitly says a holder's type must not change how a chain is computed or
  displayed.
- Returning the raw `path`. `draft.md` §8 already rules this out: driver `Node` /
  `Relationship` objects are awkward to serialise to the client.

**Consequence**: `lib/types.ts` `PathHop` is wrong as written. It pairs one node with one
share, but a path has *n+1* nodes and *n* weights. `OwnershipPath` becomes
`{ nodes: PathNode[]; weights: number[]; effective: number }` with the documented invariant
`nodes.length === weights.length + 1`, and `weights[i]` is the stake `nodes[i]` holds in
`nodes[i+1]`.

---

## R3. Every read query carries a `LIMIT`, and the cap is disclosed

**Decision**: add the limits `draft.md` §8 omits, and surface them in the UI.

| Query | `LIMIT` | Disclosed where |
|---|---|---|
| Q1 | 50 owners, **20 chains per owner** | Owner panel footnote at the row cap; per-owner note when `pathCount > paths.length` |
| Q2 | 10 | Compare result footnote when hit |
| Q3 | 5 | Not surfaced — one meeting point is named, the rest are noise |
| Q4 | 20 | Flag panel footnote when hit |
| Q5 | 5 | Flag panel footnote when hit |
| Q6 | 10 | Flag panel footnote when hit |
| Q7 | 20 | Search results footnote when hit |
| Q8 | 1 | Not surfaced — single record by unique id |

**A row limit alone does not bound Q1.** `LIMIT 50` caps owners; the `paths` array inside each
owner is unbounded, so one well-connected person on the deep-offshore branch returns 50 rows
carrying hundreds of seven-element chains. Q1 therefore orders paths largest-first *before*
collecting, slices to `allPaths[0..20]`, and projects `size(allPaths) AS pathCount` — which is
also the "reached by N chains" number Story 1 scenario 2 asks for. The sum is taken over every
path, never over the slice: capping the payload must not change the arithmetic.

**How "cap hit" is decided.** `rows.length === CAP`. This over-reports by one case — a result of
exactly 50 owners is indistinguishable from 50-of-more — and that is accepted deliberately: the
alternative (`LIMIT 51`, slice in the route) puts result-shaping logic into a handler that
Principle IV wants at twenty lines, to remove a false *warning* rather than a false *result*.
The copy is written to survive it ("showing the first 50"), not "50 of many".

**Rationale**: Constitution Principle V is unconditional ("every read query has a `LIMIT`"),
and §8 as drafted leaves Q4, Q6 and Q8 without one. The instance is 0.5 vCPU / 256 MB. The
spec's own edge case ("Very many qualifying owners… the cap is disclosed, so a truncated list
is never read as a complete one") and FR-009 make disclosure a requirement, not a nicety.

**Alternatives rejected**: relying on the natural smallness of the seed data. The background
layer is generated, and a generator bug that wires 400 owners into one company would take the
instance down during the reviewer's click-through, which is exactly the failure mode Principle
V exists to prevent.

---

## R4. "New at this threshold" is a client-side set difference against the 25% baseline

**Decision**: the company page issues two Q1 fetches: one at the active threshold and one at
the fixed default of `0.25`. An owner is badged "new at this threshold" when their id appears
in the active result and not in the baseline result. When `threshold >= 0.25` the baseline
fetch is the same request the query cache already holds and no badge can appear.

**Rationale**: FR-014 defines "newly visible" against the disclosure line, not against the
previous slider position. Both calls go through `api/useFetchOwners.ts`, whose key is
`['companies', id, 'owners', threshold]`, and the baseline's key is the page's own first fetch,
so in the common case it is a cache hit and costs nothing. The query cache owns both,
satisfying Principle IV's "server data MUST NOT be mirrored into React state".

**Amended after v1.0.0**: the baseline call is passed `enabled: false` above `0.25` rather than
a null key, and a disabled query keeps its cached data instead of reporting `undefined`. The
`threshold >= 0.25` guard in `newlyVisibleIds` is therefore load-bearing, not merely an
optimisation — remove it and stale baseline rows can badge owners at or above the default.

**Alternatives rejected**:
- Computing the flag in Q1. It needs a second aggregation pass at a fixed threshold inside the
  hottest query in the app, roughly doubling its cost for a badge.
- Holding the previous result in React state and diffing on change. That makes "new" mean
  "appeared since your last drag", which is a different and less useful claim, and it mirrors
  server data into React state.

---

## R5. Compare accepts 2–4 companies and posts `companyIds`

**Decision**: `MAX_COMPANIES` becomes `4`, the POST body is
`{ companyIds: string[], threshold?: number }`, and **`companyIds` is deduplicated before the
2–4 count is checked**.

**Rationale**: FR-016 says "two to four companies"; the scaffold stub allows 5 and names the
key `ids`. `draft.md` §9 specifies `{ companyIds, threshold }`. Both stub deviations are
scaffolding drift, and the scenario has exactly four bidders (FR-017), so 5 is a slot nothing
can fill.

The deduplication is not defensive tidying. Q2 opens with `UNWIND $companyIds AS cid`, so
`["c-cascadia", "c-cascadia"]` produces two `holdings` entries for one company, clears
`size(holdings) >= 2`, and reports a company as sharing control with itself — a false positive
in the one view whose entire output is a claim about two companies being connected. Validating
the *distinct* count also makes the 400 honest: three ids of which two are identical is a
two-company comparison, and should run as one rather than be rejected.

---

## R6. Q3 runs once per shared owner, bounded by Q2's limit

**Decision**: `/api/compare` runs Q2 once, then Q3 once per returned shared owner via
`Promise.all`, with Q2 limited to 10 rows (R3).

**Rationale**: Q3 is scoped by `$personId` — the meeting point is a property of one person's
paths, not of the company set. Merging it into Q2 would require an extra `UNWIND` over
`nodes(path)` inside the query that already carries the compare view's whole argument, and
Principle I's payoff is that a reviewer can read that query in one sitting. Ten parallel
statements against a pool of 10 is within budget; the realistic count on the seeded scenario
is one.

**Alternatives rejected**: a single merged Q2+Q3. Cheaper in round trips, more expensive in
the only currency this submission is graded in — explainability.

---

## R7. The not-found state reuses Q7 rather than adding a ninth query

**Decision**: when `/api/companies/[id]` returns 404, the company page's not-found state calls
`/api/companies?q=<fragment>` and renders the results as "nearest matches" alongside the four
example chips.

The fragment is derived from the requested id by a named helper in `lib/format.ts`:

1. strip a leading `c-` or `p-`,
2. split on `-`, take the longest segment,
3. if that segment is shorter than two characters, skip the search entirely and show only the
   example chips.

**Rationale**: the spec's "suggest the nearest matching company names" (FR edge case,
FR-029) is satisfied by the search query already in the set. A ninth query would need its own
CognoDB verification pass, its own README paragraph and its own defence in the interview, for
a state that is reached by typing a bad URL.

**Correction to the first draft of this decision**: it said "the alphabetic head of the
requested id". Ids are `c-cascadia` and `p-robert-chen`, so the alphabetic head is `c` or `p` —
one character, which `/api/companies` answers with `[]` before touching the database. The
not-found state would have suggested nothing, every time, while reading as though it worked.
Step 3 keeps that outcome possible but makes it explicit rather than accidental.

**Alternatives rejected**: a Levenshtein / fuzzy query. Neither is available in core
openCypher without APOC, which Principle V forbids.

---

## R8. Threshold lives in React state; search is debounced at 250 ms

**Decision**: the threshold is `useState` on `/company/[id]`, not a URL search param. The
search input holds its own `useState` and feeds the search query through a 250 ms debounce, which
lives in `hooks/useDebounce.ts` rather than inline in the component.

**Rationale**: the spec asks for no shareable deep link at a specific threshold, and routing
the slider through `searchParams` puts a Next router transition on every drag frame. The
threshold is exactly the "one company id and one number" that SCAFFOLD §1 says rules out a
global store. On search: FR-001's two-character minimum is already in the route handler; the
debounce is about not issuing one Bolt statement per keystroke against 0.5 vCPU.

**Alternatives rejected**: `useDeferredValue` alone for search. It defers *rendering*, not
fetching, so the request count would be unchanged — which is the cost that matters here. It
stays available for the owner-list re-sort if that render ever measures slow.

---

## R9. Database-unreachable retry is bounded and 503-only

**Decision**: the client retries only when the response status is 503, with backoff at
2 s / 4 s / 8 s and a hard stop at three attempts. The loading copy switches after 2 s to
acknowledge that the demo database can pause when idle. 400 / 404 never retry.

**Amended after v1.0.0**: the policy is unchanged; only its expression moved. It was SWR's
`onErrorRetry` in `lib/swr.ts`; it is now `retry` + `retryDelay` in `lib/query.ts`, applied once
through `queryClientConfig` on the root `QueryClient` so that no hook in `api/` restates it.

**Rationale**: `draft.md` §12 names first-request-after-pause as expected behaviour, not an
outage, and calls handling it well "a signal, not a patch". Retrying a 400 loops forever on a
bad threshold; retrying a 404 hammers the instance for a company that does not exist.
`lib/errors.ts` already maps `ServiceUnavailable`, `SessionExpired` and every
`Neo.TransientError.*` to 503, so status alone is a sufficient discriminator on the client.

---

## R10. Termination under circular ownership needs no extra guard

**Decision**: rely on Cypher's relationship-isomorphism (no relationship repeats within a
single path) plus the `*1..6` bound. No visited-set, no cycle pre-check. State this explicitly
in the README, because a reviewer will ask.

**Rationale**: FR-011 and SC-011 require a result, not an absence of cycles.
`draft.md` §7 pattern 4 plants the loop precisely so this can be demonstrated. Adding a guard
would be dead defensive code under Principle III.

**Verification**: the Orion → Vega → Lyra → Orion loop is one of the queries run against
CognoDB before the flag panel is built, not only against the local container.

---

## R11. The background generator must be deterministic

**Decision**: `scripts/seed/background.ts` derives every name, jurisdiction, year and stake
from a seeded LCG (fixed seed constant at the top of the file). No `Math.random()`.

**Rationale**: SC-010 requires re-running the load to leave record counts unchanged, and
FR-027 requires it not to duplicate records. `MERGE` gives idempotency only if the *keys* are
stable; a random generator produces a fresh 3,000 company ids on the second run and doubles
the graph. This is the single easiest way to fail SC-010 while believing the seed is
idempotent because it uses `MERGE`.

**Alternatives rejected**: writing generated data to a committed fixture file. That is the
"fixture pasted into the app" the brief explicitly rules out.

---

## R12. Flags are a discriminated union in one flat array

**Decision**: `FlagKind` becomes `'sub-threshold-aggregation' | 'circular-ownership' |
'dormant-shareholder'`, and `/api/companies/[id]/flags` returns a flat `Flag[]` where each
variant carries its own payload (totals and largest single path; the ordered cycle, as aligned
name and id lists; the shareholder's jurisdiction and incorporation year).

Each variant also carries a **link target**, because FR-023 requires every flag to lead the user
to what it concerns: `personId`, `companyId`, and `cycleIds` for the loop. The cycle was
originally projected as names alone, which made FR-023 unsatisfiable for that one variant — a
display name is not a link, and two companies can share one. Q5 now projects `cycleIds` beside
`cycle` from the same `nodes(path)` list, so the two stay positionally aligned without a mapper
zipping them (Principle IV).

**Rationale**: the current `lib/types.ts` `FlagKind` (`'shared-owner' | 'opaque-chain'`) names
flags the spec does not define and omits two it does (FR-020, FR-022). A flat array lets
`FlagPanel` map once and switch on `kind`; the existing route handler already merges three
queries into one response for exactly this reason.

**Alternatives rejected**: a grouped object keyed by flag type. The panel would then need
three render branches wired by key order, and the "no flags found" empty state (FR-023,
Story 4 scenario 4) becomes three separate emptiness checks instead of `flags.length === 0`.

---

## R13. Testing proves the arithmetic, nothing else

**Decision**: Vitest, `environment: 'node'`, `include: ['{lib,scripts}/**/*.test.ts']`. Three
tests:

1. `lib/format.test.ts` — percent precision and the boundary case (24.98% vs a 25% threshold
   resolves on the unrounded value, FR-015 / SC-003).
2. `lib/queries.test.ts` — Q1 against a local Neo4j container seeded with the Cascadia
   subgraph, asserting `effective ≈ 0.399` and two paths at `0.264` and `0.135`.
3. `lib/queries.test.ts` — Q4 against the Harborline subgraph, asserting three paths at `0.09`
   each with a total of `0.27` and `largestSinglePath < 0.25`.

Container-backed tests use `describe.skipIf(!process.env.COGNODB_URI)` so the suite passes on
a machine with no database.

**That guard only works if Vitest can see `.env.local`, and by default it cannot.** `npm run
test` is `vitest run`; Vitest does not read `.env.local` into `process.env`, Node's
`--env-file` is not on the permitted `NODE_OPTIONS` list, and `dotenv` is a denied dependency.
Left as drafted, `COGNODB_URI` is always undefined, both query tests always skip, and the suite
reports green having executed only the format test — the two tests that exist to prove the
graded artifact never run, and nothing says so.

The fix uses what Vitest already ships. `vitest.config.ts` becomes:

```ts
import { loadEnv } from 'vite'

export default defineConfig(({ mode }) => ({
  test: {
    environment: 'node',
    include: ['{lib,scripts}/**/*.test.ts'],
    env: loadEnv(mode, process.cwd(), ''),   // '' = no prefix filter, so COGNODB_* is included
  },
  // …resolve.alias unchanged
}))
```

`loadEnv` comes from `vite`, which is already a transitive dependency of Vitest — no new
package, no denied dependency. The skipped tests also log why they skipped, so a green run
never quietly means "did not test the queries".

**Rationale**: the constitution's testing policy and SCAFFOLD §4 both say the reviewer's doubt
is about the data model, so tests are spent there. No React component tests, no jsdom, no
Testing Library — all three are on the denied-dependency list.

---

## R16. Q7 must be indexable, and `isBidder` must never be null

**Decision**: seed a denormalised `nameLower` on every `Company`, index it with a **`TEXT`**
index, and have Q7 read `c.nameLower CONTAINS toLower($q)`. Write `isBidder` explicitly on
every company (`false` by default) *and* wrap both the projection and the sort in
`coalesce(c.isBidder, false)`.

**Rationale**: two independent defects in the same query, both invisible on a hand-made test
graph and both fatal on the seeded one.

- `data-model.md`'s original `CREATE INDEX company_name FOR (c:Company) ON (c.name)` is a range
  index. Range indexes serve `=` and `STARTS WITH`; they do not serve `CONTAINS`. And
  `toLower(c.name)` applies a function to the property, which makes the predicate unindexable
  regardless of index kind. So the index was never used by the only query that reads `name`,
  which is both a full label scan on every keystroke against 0.5 vCPU *and* a dead index under
  Principle III. A `TEXT` index is the kind that answers `CONTAINS`, and it can only answer it
  against a bare property — hence `nameLower`.
- Neo4j sorts nulls **first** in descending order. `ORDER BY c.isBidder DESC` therefore ranks
  every company *without* the property above all four bidders. FR-001 and SC-013 are the
  headline requirement ("bidders shown first"), and they would have failed only once the
  3,000-company background layer landed — after the query had already been verified against a
  small graph and ticked off.

**Alternatives rejected**: a full-text index via `db.index.fulltext.queryNodes`. Better ranking,
but it is a `db.*` procedure call rather than core Cypher, and Principle V's "core openCypher
only" exists precisely to avoid discovering at hour 44 that CognoDB exposes it differently.
`CONTAINS` over a `TEXT` index is enough for a two-character fragment search.

---

## R17. `REGISTERED_IN` is traversed by Q8 or it is deleted

**Decision**: Q8 adds `OPTIONAL MATCH (c)-[:REGISTERED_IN]->(j:Jurisdiction)` and returns
`jurisdictionName` and `isOffshore`. The facts panel renders "KY — Cayman Islands (offshore)".

**Rationale**: the seed created `Jurisdiction` nodes, `REGISTERED_IN` edges and an `isOffshore`
flag that **no query in the set read**. Under Principle III that is dead data — the same defect
as an unreachable export, and more embarrassing in a walkthrough, because the data model diagram
in the README would show a relationship the code never follows. Two ways out: delete the label,
or use it. Using it costs one `OPTIONAL MATCH` and improves the thing FR-025 already asks for, so
the deep-offshore chain reads as jurisdictions rather than as two-letter codes.

**Alternatives rejected**: dropping `Jurisdiction` and keeping only the code string. It is a Key
Entity in the spec, and the offshore flag is what makes pattern 5 legible.

---

## R18. The four bidders are a committed constant, and `ComparisonResult.companies` is dropped

**Decision**: add `lib/bidders.ts` exporting `BIDDERS` (id, name, jurisdiction, editorial hook).
`scripts/seed/core.ts` imports it as the source of truth for those four nodes; the landing chips
and the compare picker read it directly. `ComparisonResult` loses its `companies` field.

**Rationale**: nothing in the query set answers "which companies are the bidders" — Q7 needs a
two-character fragment, Q8 needs an id. Yet FR-002 needs the four up front for the chips and
FR-017 needs them pre-selected on `/compare`. The chip labels are editorial copy ("what makes
this company interesting") that could never have come from the graph, so the constant has to
exist anyway; having the seed read *from* it, rather than both restating the same four
companies, is what keeps it to one definition (Principle I).

That also settles `ComparisonResult.companies`. R1 renumbered Q3 from `Q3_COMPARE_FACTS` to
`Q3_MEETING_POINT` and deleted the query that used to fill it, leaving the contract promising a
field with no producer. The compare page holds its own selection — `BIDDERS` on first load, the
picker afterwards — so echoing it back was never load-bearing, and `holdings[].companyName`
already names the companies inside each result.

**Alternatives rejected**: a ninth query (`MATCH (c:Company) WHERE c.isBidder`) for four ids
fixed by the scenario — a CognoDB verification pass and a README paragraph bought with a round
trip. Or four Q8 calls to rebuild the echo, which fetches directors and shareholders to display
a name.

---

## R19. Q8 aggregates one `OPTIONAL MATCH` at a time

**Decision**: interleave `OPTIONAL MATCH` and `collect` so directors are aggregated before
shareholders are expanded, and drop the empty-collection rows with a list comprehension
(`[x IN ds WHERE x.name IS NOT NULL]`) inside Cypher.

**Rationale**: two sibling `OPTIONAL MATCH`es before one `RETURN` is a cartesian product — 5
directors and 10 shareholders is 50 rows, and `collect(DISTINCT …)` conceals that in the output
without avoiding the work. Aggregating between them holds it at one row.

The second half matters more than the performance. The earlier draft handled `collect`'s
`{name: null}` filler by filtering it **in the mapper**, and had to carve out an exception to
Principle IV's "mappers MUST NOT filter" in `plan.md`, in `data-model.md` and in the file
itself. Doing it in Cypher deletes the exception. A rule with one documented exception is a rule
that gets a second one; a mapper that grows a `.filter()` should now read as a defect, with
nothing to point at as precedent.

---

## R20. Every `LIMIT` is paired with a total `ORDER BY`

**Decision**: add a tiebreak to Q1 (`, name`), Q2 (`, name`), Q3 (`, name`), Q4 (`, name`),
Q5 (`ORDER BY size(cycle), cycleIds`, plus `DISTINCT`) and Q6 (`ORDER BY o.percent DESC, name`).

Q5's tiebreak is the id list rather than a name, and that is load-bearing rather than tidy. Its
`DISTINCT` sits on `nodes(path)`, not on the projected name list, so that two loops sharing a
name sequence stay two rows — FR-023 needs their ids to link, and the spec's "two entities with
similar names" edge case says they are genuinely different loops. Once both rows survive, a
name-based `ORDER BY` cannot separate them and the `LIMIT 5` is back to being a coin flip. Ids
are unique, so `size(cycle), cycleIds` restores totality. Deduplicating on one key while sorting
on another is the general shape of this bug, and it is worth recognising elsewhere.

**Rationale**: `LIMIT` without a total ordering is a nondeterministic truncation. Neo4j is free
to return ties in any order, and it will not return them in the same order as the plan changes
size — which means the seeded dataset behaves one way locally and another way on CognoDB, and
the difference shows up as a validation scenario that passed yesterday.

Q3 is the sharp case: the compare route reads **row zero** as the meeting point, so a tie on
`reach` makes V6's "Meridian Asset Group is named" assertion a coin flip. Q6 gains a meaningful
order rather than merely a stable one — the largest dormant holder is the one worth surfacing
when ten are cut to ten.

---

## R14. Ordering constraint: `shadcn init` runs before the palette lands

**Decision**: run `npx shadcn@latest init` (base colour **Neutral**) and
`npx shadcn@latest add button input slider badge card skeleton separator collapsible checkbox
alert` **before** editing `app/globals.css`.

**Rationale**: `init` rewrites `globals.css`, injecting its own `:root` and `@theme inline`
blocks. Applying the SCAFFOLD §7 palette first means doing it twice. The same pass removes
create-next-app's `prefers-color-scheme: dark` block, which SCAFFOLD §7 says goes when the
palette lands, and replaces the Geist font wiring in `app/layout.tsx` with IBM Plex.

**Alternatives rejected**: hand-writing the ten primitives. Principle II settles this — shadcn
is the component library and assembly speed beats novelty at 48 hours.

---

## R15. CognoDB verification is a blocking first task

**Decision**: before any query is written, run `draft.md` §5's probe against **CognoDB**
(not the local container) and confirm `nodes = ['a','b','c']`, `product = 0.2`. Then run `PING`
through `lib/neo4j.ts`'s `read()` from a throwaway script. Both are outstanding items in the
SCAFFOLD §11 definition of done.

**Rationale**: every query in the set depends on variable-length paths, `nodes()`,
`relationships()` and `reduce()`. `draft.md` §15 makes this non-negotiable item 1, and
SCAFFOLD §9 names "two days of local work followed by a first CognoDB run at hour 44" as the
documented way this assignment gets failed.

---

## R21. Delivery is sliced per commit, and every commit leaves the tree green

**Decision**: the 91 tasks in `tasks.md` are grouped into **75 commits** enumerated in
`commits.md`. Each commit has one conventional-commit subject, an explicit task set, one owning
agent, and a stated gate. No commit spans two user stories, and no commit leaves
`npm run lint && npm run typecheck && npm run build` failing.

**Rationale**: the assignment is graded on a walkthrough, and `git log` is the cheapest possible
narration of a 48-hour build. A history of "wip", "fixes" and one 4,000-line "implement app"
deletes the argument that the structural rules — all Cypher in one file, thin handlers, mappers
as the only record-aware module — were followed on purpose rather than reconstructed afterwards.
It also makes the drop order in `plan.md` executable: dropping US5 is dropping two named commits,
not unpicking a merge.

The per-commit granularity is set by a single test: **can a reviewer read the diff without
opening another file?** That is what puts each query in its own commit alongside its CognoDB
verification, rather than batching all eight into one `lib/queries.ts` commit that no one can
review.

**Alternatives rejected**:
- One commit per task (78). The verification tasks produce no diff of their own, so a third of
  the history would be empty commits or commit messages describing a console session.
- One commit per phase (8). `feat: user story 1` is a 19-task diff spanning queries, mappers,
  three routes, four components and two pages. That is the thing being avoided.

**Consequence**: verification tasks are folded into the commit that introduces the query they
verify (`T021` into `C19`, and so on), so the commit message can state the CognoDB result as
evidence. A query whose verification failed does not get committed.

---

## R22. Primitives stay in `components/ui/` — the `components/shared/` move is retracted

**Decision**: shadcn's primitives live in `components/ui/`, at shadcn's default `aliases.ui`.
`components.json` is not edited. Feature components stay in `components/`, state components in
`components/states/`.

**History, because this entry was briefly the opposite.** While planning the commit slicing the
repo owner asked for every primitive to sit in a `shared` folder, and this decision was written
as an amendment moving them to `components/shared/` with `aliases.ui` overridden. The owner then
settled it: the two folders mean the same thing, so the default stays. Retracted the same day,
before any file was created under either path.

**Rationale for the retraction**: the amendment bought a rename and cost a contradiction with
two governing documents. `docs/wexa-ai-SCAFFOLD.md` §5 and `CLAUDE.md` § Structure both say
`components/ui/`, and Governance §3 makes the `docs/` pair authoritative — so the override had to
be carried in three files forever to buy a folder name that reads marginally better to someone
who does not already know shadcn's convention. `components/ui/` is also what every shadcn
instruction, `add` command and piece of documentation assumes, which is worth more than the
naming preference it costs.

**Kept from the original entry**: the underlying rule, which was never in dispute. **One address
for primitives.** Whatever it is called, there is exactly one folder for them, and a second one
beside it is the ambiguity to avoid.

**Recorded rather than deleted** so the question is not re-asked, and so a reader who sees this
numbering gap does not go looking for a decision that was made and then quietly dropped.

---

## R23. UI authoring is `ui-ux-pro-max`; integration is `senior-fe-engineer`

**Decision**: every commit in `commits.md` names one owning agent.

| Agent | Owns | Commits |
|---|---|---|
| `/ui-ux-pro-max` | design system, primitives, every visual component, copy inside components, accessibility and responsive passes | 19 |
| `/senior-fe-engineer` | Cypher, mappers, route handlers, page wiring, the `api/` query hooks, seed scripts, tests, build gates, README | 46 |

The boundary is **who owns the file**, not who has an opinion about it. A component's markup,
tokens and states belong to `ui-ux-pro-max`; the `api/` hook that feeds it, the mapper behind that,
and the query behind that belong to `senior-fe-engineer`. Where a commit needs both — the
"new at this threshold" badge is a set difference (R4) rendered as a badge — it is owned by the
agent holding the **harder-to-reverse** half, which is the data logic.

**The standing brief for `/ui-ux-pro-max`** is recorded once in `commits.md` and inherited by
every UI commit: build to the visual standard of a current AI-company product surface —
generous spacing, restrained type scale, real hierarchy, no default-shadcn-grey flatness — and
keep every primitive in `components/ui/`.

That brief operates **inside** three non-negotiable constraints, which it does not get to
reinterpret:

1. **The SCAFFOLD §7 palette and the amber rule.** `--flag` and `TriangleAlert` appear on red
   flags and nowhere else (FR-024). A modern surface that spends amber on a hover state has
   broken the one thing the flag panel is for.
2. **No dark mode.** shadcn writes a `.dark` block; it is left in place and never toggled. A
   half-tuned dark theme reads worse than none.
3. **The denied-dependency list.** No second component library, no second icon set, no Framer
   Motion. One CSS transition is the entire motion budget, and it is gated behind
   `prefers-reduced-motion`.

**Rationale**: the two skills have opposite failure modes. `ui-ux-pro-max` left to wire data
will reach for a state library or hold server data in React state (Principle IV);
`senior-fe-engineer` left to design will ship shadcn defaults, which is the "looks like every
other take-home" outcome. Naming the owner per commit is cheaper than arbitrating it per file.

**Alternatives rejected**: one agent for everything. It is faster in wall-clock and worse in
both directions, and the hand-off table in `CLAUDE.md` already draws this exact line — this
decision extends it from "the scaffold phase" to the whole build.

---

## R24. The ownership diagram uses `@xyflow/react` + `@dagrejs/dagre`

**Decision**: User Story 6's diagram is rendered with `@xyflow/react` (React Flow) `^12.11.2`,
laid out by `@dagrejs/dagre` `^3.1.0`. Both are runtime dependencies.

**No visualisation library is denied by this repo.** The choice is constrained by a
requirement instead, which is the stronger constraint and the one that survives being asked
about: **FR-045 forbids physics.** The diagram must place entities by hop distance from the
subject company and produce the same arrangement for the same data every time, with no
simulation and no settling animation. Everything below is judged against that.

| Candidate | Verdict |
|---|---|
| `@xyflow/react` 12.11.2 | **Chosen.** The common choice for node diagrams in React, actively maintained, peer range `react: >=17` so React 19.2 is in scope. Supplies edges, labels, focus and viewport handling that would otherwise be hand-written SVG, and is layout-agnostic — it takes positions rather than computing them, which is what FR-045 needs. |
| `@dagrejs/dagre` 3.1.0 | **Chosen.** Layered DAG layout, synchronous and deterministic — exactly FR-045, and what React Flow's own layouting documentation reaches for. |
| `elkjs` 0.12.0 | Rejected. Better layouts, but runs in a worker and is asynchronous, adding a source of non-determinism and a loading seam for a graph bounded at six hops and a legibility budget. |
| `d3` | Rejected. `d3-force` is a simulation, which FR-045 rules out. `d3-hierarchy` would suit a tree, but ownership is a DAG — an entity is reachable by several chains and must still be drawn once (FR-041) — and the rest of the toolkit is surface area with no user here. |
| `cytoscape` | Rejected. Its `dagre` and `elk` layout extensions would satisfy FR-045, but it renders to its own canvas outside React's tree, which makes FR-049's keyboard operability and text-for-assistive-technology obligations a fight rather than a default. |
| `react-force-graph` | Rejected. Force-directed by definition. Adopting it would mean disabling the only thing it does. |
| Hand-drawn SVG | Rejected. Defensible — the needed layout is a barycentre pass over ≤6 layers — but the repo owner's call is to use an established library, and React Flow removes the edge-routing and focus-management work without costing determinism. |

**The library's defaults are not the product's requirements.** React Flow ships dragging,
panning, zooming, minimaps and freely positioned nodes switched on. FR-045 requires a
deterministic arrangement and FR-046 requires that no node moves when a selection changes.
Those defaults are therefore explicitly disabled, not inherited. A capability that arrives
because it was on by default is scope that cannot be defended in the interview, which is the
same test every other dependency in this repo has to pass.

**Accessibility stays ours.** FR-049 requires the structure to reach assistive technology as
text and every node to be keyboard operable. Whatever the library provides is a starting point;
the obligation is the product's and is verified against SC-009's keyboard and screen-reader
criteria, not against the library's own claims.

**Sequencing.** Neither package is installed during Stories 1 to 5. Story 6 is gated behind
FR-039, so installing early only adds two unused runtime dependencies to a build that does not
reference them. The install belongs in the first Story 6 commit.

**Governing documents carrying this decision**: `.specify/memory/constitution.md`
(Principle VII's diagram rules and the dependency section), `docs/wexa-ai-SCAFFOLD.md` §4
Step 4, and `CLAUDE.md` (Stack table and the Do-not-install note). `data-model.md` and
`contracts/` are untouched — FR-040 adds no stored data, no query and no endpoint.

---

## R25. CognoDB is Neo4j-compatible, not Neo4j — four differences that changed the code

**Added 2026-08-05, from the implementation pass, and it is the finding R15 exists to produce.**

R15 made the CognoDB probe a blocking first task on the reasoning that the managed instance
might reject something local Neo4j accepts. It did — four times, and the first was fatal to a
query as designed.

| Difference | Verified behaviour | Consequence |
|---|---|---|
| **Variable-length expansion is node-unique, not relationship-unique** | `(c)-[:OWNS*2..6]->(c)` returns 0 rows on a planted 3-cycle. A `*n..m` walk never revisits a node, so it cannot return to its start. A fixed-length pattern *can*, and `(a)-[:OWNS*1..6]->(m)-[:OWNS]->(a)` matches. | **Q5 as specified returns nothing, ever.** Rewritten as a bounded walk away from the subject plus one explicit closing hop. R10's termination argument survives and strengthens: node-uniqueness is stricter than relationship-isomorphism, so the `*1..6` bound is belt to its braces. |
| **A `path` variable over a multi-segment pattern captures only the last segment** | `MATCH path = (a)-[:OWNS]->(b)-[:OWNS]->(c)-[:OWNS]->(a) RETURN nodes(path)` yields 2 nodes, not 4. A var-length *relationship* variable, by contrast, binds to a Path over its own segment. | The obvious Q5 rewrite silently produces a two-element cycle. The loop is rebuilt from `nodes(rels) + [c]`. Q1, Q2, Q3 and Q4 are unaffected: each uses one var-length segment, where `nodes()`, `relationships()` and `reduce()` behave exactly as documented. |
| **`DISTINCT` does not collapse equal lists of node values** (it does collapse equal lists of strings) | The two-parallel-edge probe returned 3 rows under `WITH DISTINCT nodes(path)`, 2 under `DISTINCT` over the projected id and name lists. | Q5 takes `DISTINCT` over the id and name lists. This is the exact defect the second `quickstart.md` Step 0 probe was written to catch, caught by that probe. |
| **`CREATE TEXT INDEX` and `CALL … IN TRANSACTIONS` are syntax errors; `EXPLAIN` returns no plan** | Only `CREATE INDEX` (RANGE) and `CREATE FULLTEXT INDEX` parse. `PROFILE` runs the query but emits no plan rows. | R16's TEXT index is unavailable, so Q7's `CONTAINS` is a scan whose cost is **measured** (~740 ms over 3,022 companies, inside SC-007) rather than assumed, and T021's "`EXPLAIN` shows the index" acceptance is replaced by that measurement. Teardown batches in `scripts/seed.ts` instead. All four recorded in the README. |

The pattern across all four is the same one R16–R20 share: **every difference is invisible on a
hand-made graph and decisive on the real one**, and none of them fails loudly. Q5 returns an
empty list, which reads exactly like "this company has no circular ownership" — the single most
plausible-looking wrong answer the app could give.

---

## Unknowns remaining

None. Every `NEEDS CLARIFICATION` raised while filling Technical Context is resolved above.

R25 was added by the implementation pass; R16–R20 by a review pass over the Phase 1 artifacts,
rather than by a question the spec raised. They correct defects in the design itself, and each one shares a property worth
naming: **all five pass on a hand-made subgraph and fail on the real one.** Q7's null ordering
needs 3,000 background companies to bite, Q1's unbounded `paths` needs a fan-out, Q8's cartesian
product needs a company with several directors *and* several shareholders, Q3's tie needs two
meeting points, and the Vitest env gap hides itself behind a green suite. That is the class of
defect the CognoDB-first rule in R15 exists to catch, and the reason each of these carries a
verification step naming the full dataset.
