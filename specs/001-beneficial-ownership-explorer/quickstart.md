# Quickstart — validating the Beneficial Ownership Explorer

**Feature**: `001-beneficial-ownership-explorer`

How to run this feature and prove it works end to end. Every scenario below maps to a numbered
success criterion in `spec.md`, so a green pass here is evidence, not vibes.

This is a run-and-verify guide. Implementation detail lives in `data-model.md`,
`contracts/` and `tasks.md`.

---

## Prerequisites

- Node 24.x (22 LTS minimum)
- A CognoDB free-tier instance, or Docker for the local loop
- `npm install` already run

### Environment

```bash
cp .env.example .env.local
```

```bash
COGNODB_URI=bolt+s://<instance-id>.databases.cognodb.com
COGNODB_USER=cognodb
COGNODB_PASSWORD=<shown exactly once at instance creation>
```

The host ends in **`.com`**. The assignment brief (`docs/wexa-ai.pdf` §3, transcribed into
`docs/wexa-ai-draft.md` §5) says `.cloud`; that is wrong. The `cognodb.cloud` zone does not
resolve at any level — apex, `databases.` or instance — while
`<instance-id>.databases.cognodb.com` resolves and completes a Bolt 5.4 handshake. Verified
2026-08-05. Paste the URI the console gives you and do not adjust it toward the brief. Getting
it wrong fails with a DNS error that reads nothing like a credential problem.

`.env.local` is never committed. `.gitignore` carries `.env*` with a `!.env.example` negation.

### Optional local container

Build against local, verify against CognoDB.

```bash
docker run -d --name ot-dev \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/devpassword \
  neo4j:5
```

```bash
COGNODB_URI=bolt://localhost:7687
COGNODB_USER=neo4j
COGNODB_PASSWORD=devpassword
```

---

## Step 0 — verify CognoDB before anything else

Blocking. Run in the CognoDB console, against CognoDB, not the container.

**Console, not the driver, and not by preference.** Both blocks below are multi-statement scripts,
and Bolt executes exactly **one** statement per `run()` — semicolon-separated scripts are a
console and `cypher-shell` feature, not a protocol feature. They also `CREATE` and `DETACH
DELETE`, which `lib/neo4j.ts`'s `read()` cannot carry: it wraps every query in
`session.executeRead()`, and Neo4j rejects writes in a read transaction server-side. Reaching for
`read()` here fails on the first statement with an access-mode error that reads like a
credentials problem. Do not add a `write()` beside it to work around this — `tasks.md` § FR-031
makes "the driver is reached through `read()` alone" the thing that keeps the product read-only,
and `scripts/seed.ts` keeps its own `executeWrite` local to `scripts/` for exactly that reason.

```cypher
CREATE (a:Probe {id: 'a'})-[:OWNS {percent: 0.5}]->(b:Probe {id: 'b'})
CREATE (b)-[:OWNS {percent: 0.4}]->(c:Probe {id: 'c'});

MATCH path = (a:Probe {id: 'a'})-[:OWNS*1..3]->(c:Probe {id: 'c'})
RETURN [n IN nodes(path) | n.id] AS nodes,
       reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS product;

MATCH (p:Probe) DETACH DELETE p;
```

**Expected**: one row, `nodes = ['a','b','c']`, `product = 0.2`.

If any of it fails, stop and report before building. Every query in the set depends on
variable-length paths, `nodes()`, `relationships()` and `reduce()`.

Then the second probe, which Q5 depends on and nothing else does. It is separate because it
tests three things the first block does not, all of which are cheap to prove now and expensive
to discover after `scripts/seed/core.ts` is written:

```cypher
// a1 sits on TWO loops whose NAMES are identical and whose ids are not,
// and the first loop carries a parallel edge.
CREATE (a1:Probe {id:'a1', name:'Orion'}),
       (b1:Probe {id:'b1', name:'Vega'}), (c1:Probe {id:'c1', name:'Lyra'}),
       (b2:Probe {id:'b2', name:'Vega'}), (c2:Probe {id:'c2', name:'Lyra'})
CREATE (a1)-[:OWNS {percent:0.5}]->(b1), (b1)-[:OWNS {percent:0.5}]->(c1),
       (c1)-[:OWNS {percent:0.5}]->(a1)
CREATE (b1)-[:OWNS {percent:0.3}]->(c1)   // parallel edge: must NOT add a row
CREATE (a1)-[:OWNS {percent:0.5}]->(b2), (b2)-[:OWNS {percent:0.5}]->(c2),
       (c2)-[:OWNS {percent:0.5}]->(a1);

MATCH path = (c:Probe {id:'a1'})-[:OWNS*2..6]->(c)
WITH DISTINCT nodes(path) AS loop
RETURN [n IN loop | n.name] AS cycle,
       [n IN loop | n.id]   AS cycleIds
ORDER BY size(cycle), cycleIds
LIMIT 5;

MATCH (p:Probe) DETACH DELETE p;
MATCH (p:Probe) RETURN count(p) AS leftover;
```

**Expected**: exactly **two** rows, both `cycle = ['Orion','Vega','Lyra','Orion']`, with
`cycleIds` `['a1','b1','c1','a1']` then `['a1','b2','c2','a1']`, in that order and identical on a
re-run. Then `leftover = 0`.

> **Amended 2026-08-05 (R25).** Run against CognoDB, the query as written above returns **zero
> rows**, and the two `DISTINCT`/`ORDER BY` behaviours it was written to test are never reached.
> Use the shipped form from `lib/queries.ts` for this probe — the expected output is unchanged:
>
> ```cypher
> MATCH (c:Probe {id:'a1'})-[rels:OWNS*1..5]->(:Probe)-[:OWNS]->(c)
> WITH DISTINCT [n IN nodes(rels) | n.name] + [c.name] AS cycle,
>               [n IN nodes(rels) | n.id]   + [c.id]   AS cycleIds
> RETURN cycle, cycleIds
> ORDER BY size(cycle), cycleIds
> LIMIT 5;
> ```
>
> The failure list below still applies verbatim, with one addition: **zero rows** means the
> single-segment form was used, and CognoDB's node-unique variable-length expansion cannot close
> a loop. That is the finding, not a bug in the probe.

Each part of that is a specific failure:

- **Three rows** — the parallel edge leaked. `DISTINCT` is not collapsing on the node list.
- **One row** — `DISTINCT` is still collapsing on names, so two genuinely different loops became
  one and the second has no row to carry its ids. FR-023 loses its link target.
- **Rows swapping between runs** — `ORDER BY` on a list value is not doing what it should on this
  Cypher version, and Q5's `LIMIT 5` is a nondeterministic cut (R20). This is the one worth
  running the probe for; everything else here is more predictable.
- **`leftover` above 0** — the teardown did not run. Delete the nodes before seeding, or T017's
  "record counts unchanged" check (SC-010) starts measuring debris.

Then prove the app's own driver path:

```bash
npx tsx --env-file-if-exists=.env.local -e "
import('$PWD/lib/neo4j.ts')
  .then(m => (m.default ?? m).read('RETURN 1 AS ok'))
  .then(r => { console.log(r); process.exit(0) })
  .catch(e => { console.log('FAIL', e.code || e.name, e.message); process.exit(1) })
"
```

**Expected**: `[ { ok: 1 } ]`. A `{low, high}` object here means
`disableLosslessIntegers: true` was lost.

Three details in that command are not decoration, and the shorter form that looks like it
should work does not:

- **An absolute path with the `.ts` extension.** `import('./lib/neo4j')` resolves against the
  eval context rather than the repo, and silently returns a module with no `read` on it.
- **`(m.default ?? m)`.** `tsx -e` compiles to a CJS output format, so a dynamic import of a TS
  module lands its named exports under `.default`. Calling `m.read(…)` directly fails with
  `TypeError: m.read is not a function` — which reads like a broken export rather than an
  interop wrapper, and is the reason this note exists. Top-level `await` is unavailable in the
  same eval for the same reason, hence the promise chain.
- **An explicit `process.exit`.** The driver keeps its connection pool open, so without it the
  command prints the right answer and then hangs.

None of this applies to `scripts/seed.ts` or to the app, which are real modules under Next's and
tsx's normal ESM resolution. It applies only to this one throwaway `-e` invocation.

---

## Step 1 — seed

```bash
npm run seed
```

**Expected**: constraints and indexes created, core scenario planted, ~3,000 background
companies and ~1,200 people loaded, finishes in well under a minute.

Missing credentials must fail with
`Missing CognoDB credentials. Copy .env.example to .env.local.` — not a network error.

### Validate idempotency (SC-010, FR-027)

```cypher
MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n ORDER BY label;
```

Record the counts, run `npm run seed` again, run the count again.

**Expected**: identical counts. A change means the background generator is not deterministic —
see research R11.

Then check that no company was written without the properties Q7 sorts and searches on — one
omission is enough to rank 3,000 background companies above the four bidders (R16):

```cypher
MATCH (c:Company)
WHERE c.isBidder IS NULL OR c.nameLower IS NULL
RETURN count(*) AS unsafe;
```

**Expected**: `unsafe = 0`.

`npm run seed:reset` tears the graph down first. Use it when the schema changes, not routinely.
Teardown is batched with `CALL … IN TRANSACTIONS` (`data-model.md` §1) — a single-transaction
`DETACH DELETE` over ~4,200 nodes is an OOM risk on 256 MB, in the one command whose job is
getting back to a clean state.

---

## Step 2 — run

```bash
npm run dev      # http://localhost:3000
```

```bash
npm run lint && npm run typecheck && npm run build && npm run test
```

All four must pass — these are the merge gates.

`npm run test` must report the two query tests as **run, not skipped**. They are guarded by
`skipIf(!process.env.COGNODB_URI)`, and Vitest does not read `.env.local` on its own; the
`test.env` / `loadEnv` wiring in `vitest.config.ts` (R13) is what feeds it. Without that the
suite goes green having executed only the format test, which is worse than a red one.

---

## Step 3 — validation scenarios

Each scenario states what to do and what must be true. Run them against CognoDB before the
submission, not only against the container.

V1 to V14 are the product. **V15 to V18 apply only if User Story 6 shipped** — they are the
diagram's own criteria (SC-014 to SC-018), and a build without the diagram is expected to skip
them, not to fail them.

### V1 — cold start to an answer (SC-001, FR-002)

Open `/` with no prior knowledge. The scenario is named in one line and four labelled bidder
chips are offered.

**Pass**: clicking the Cascadia chip reaches its beneficial owner list in under 30 seconds
without typing anything.

### V2 — two paths to one person (SC-002, SC-003, FR-006 to FR-008)

On `/company/<cascadia-id>`, find **Robert Chen** at **39.9%**, marked as reached by 2 paths.
Expand him.

**Pass**: two chains render as indented ledger tape.

```
Robert Chen
  └ 80%  Meridian Asset Group
      └ 60%  Pacific Holdings LLC
          └ 55%  Cascadia Infrastructure LLC
  0.80 × 0.60 × 0.55 = 26.4%
```

The second chain shows `0.45 × 0.30 = 13.5%`. `26.4 + 13.5 = 39.9`, the displayed total, to the
displayed precision. A non-technical reader can restate the multiplication unaided.

### V3 — sub-threshold aggregation (FR-007, FR-020)

On `/company/<harborline-id>` at the default 25%, find **Diane Okafor** at **27.0%** with three
paths at 9.0% each.

**Pass**: she appears in the owner list (the threshold was applied to the sum, not to the
individual chains) *and* in the flags panel with both her total and her largest single path.

### V4 — threshold movement (SC-004, FR-013, FR-014)

Drag the threshold from 25% to 10% on Harborline.

**Pass**: at least one additional owner appears carrying a "new at this threshold" badge; the
previous result stays on screen during the drag rather than flashing empty; the owner sitting
at 24.2% appears once the threshold drops below 25%.

**And the flags panel recomputes with it.** FR-013 governs both panels, not just the owner list.
Q4 holds Diane Okafor while `total >= $threshold AND largestSinglePath < $threshold`, so her
sub-threshold flag survives the drop to 10% — her largest single path is 9.0%, still under the
line — and **disappears once the threshold goes below 9.0%**. Drag on to 5%: at that level each
of her three chains clears the line on its own, so the pattern the flag describes ("every
individual chain is below the line, the total is not") has stopped being true and the flag is
correctly gone while she stays in the owner list.

That transition at 5% is the assertion worth making, because it is the one a hardcoded `0.25`
cannot fake. The circular-ownership flag is unchanged at every threshold; a cycle is structural,
not proportional (Q5 takes no threshold at all).

### V5 — threshold boundary (FR-015, SC-003)

Set the threshold to exactly 25% on a company holding an owner near the line.

**Pass**: inclusion matches the unrounded value. A displayed "25.0%" never appears in a list
the owner was excluded from, and vice versa.

### V6 — shared control (SC-005, FR-016 to FR-018)

Open `/compare` with no configuration.

**Pass**: the four bidders are pre-selected (from `lib/bidders.ts` — no endpoint lists them,
R18), **Robert Chen** is reported across Cascadia and Summit Ridge with an effective percentage
in each, and **Meridian Asset Group** is named as the meeting point.

The meeting point is row zero of Q3, so this assertion depends on Q3's total ordering (R20).
If it ever names a different entity between two runs on unchanged data, the tiebreak has been
dropped, not the data changed.

### V7 — the negative results (SC-006, FR-019)

Open `/company/<delta-civil-works-id>`.

**Pass**: no flags, no indirect controlling owner, two direct individual shareholders at 60/40.
The panel says so plainly rather than rendering an empty box.

Then compare two companies with nothing in common.

**Pass**: "no shared control found" as a definite result, not an error or a blank screen.

### V8 — circular ownership terminates (SC-011, FR-011, FR-021)

Open the company inside the Orion → Vega → Lyra loop.

**Pass**: the page returns a result rather than hanging, and the flags panel names the entities
in the loop in order.

### V9 — the four states (SC-008, SC-009, FR-029, FR-030)

| State | How to produce it |
|---|---|
| Loading | Throttle the network in devtools; skeletons must be shaped like the result, not a spinner |
| Empty | Raise the threshold to 50% on any company with no owner that high |
| Not found | Visit `/company/does-not-exist`; nearest matches are suggested |
| Unreachable | Stop the container, or set `COGNODB_URI` to an unreachable host, and reload |

**Pass**: all four render on every data view. The unreachable state gives a plain explanation
plus a working retry, and shows no stack trace, connection string, credential or raw driver
code.

**There are four data views, not three.** Search, the owner list, the compare result, **and the
flags panel** — the flags panel issues its own request to its own endpoint, so it has its own
four states and neither of the page-level fallbacks covers them: `app/error.tsx` catches
render-time throws, not a failed client fetch, and `app/company/[id]/loading.tsx` resolves before
either client fetch settles. Run the table against the flags panel specifically:

- **Loading** — a flag-shaped skeleton inside the panel, not a spinner and not a blank gap.
- **Empty** — Delta Civil Works says "no flags found" (this is also V7).
- **Not found** — does not apply; the parent 404 already owns a company id that does not exist.
- **Unreachable** — kill the database *after* first paint and refetch by moving the threshold:
  the flags panel shows its own retry and **the owner list above it stays on screen**. A failed
  flags fetch that blanks the answer the page exists to give has failed this scenario even
  though it rendered an error state.

### V10 — performance (SC-007)

**Pass**: owner list, comparison and flag set each return in under 3 seconds on the seeded
dataset, and the threshold slider stays responsive while a request is in flight.

### V11 — search (SC-013, FR-001)

Type a two-character fragment.

**Pass**: matches return, with the contract's bidders listed first, each showing its
jurisdiction. A fragment matching nothing gives the empty state with the chips still reachable.

Run this **against the full seeded dataset**, never against a hand-made subgraph. Both of Q7's
corrected defects — the unindexable predicate and the null-ordering flip that ranks non-bidders
first (R16) — are invisible on ten companies and decisive on three thousand.

### V12 — accessibility floor (SC-012, FR-034 to FR-036)

**Pass**:
- Every view completes start to finish with the keyboard only — search, chips, threshold, owner
  expansion, compare selection — with focus visible at every step.
- Every view is readable at 375px wide; the chain breakdown keeps its indentation and its digit
  alignment.
- With `prefers-reduced-motion: reduce` set, the owner list re-sorts with no animation.
- The amber `--flag` token and the `TriangleAlert` glyph appear on flags and nowhere else.

If the diagram shipped it is inside this floor, not beside it (FR-049): every node keyboard
reachable with visible focus, every selection operable without a pointer, the structure available
**as text** to assistive technology so a screen-reader user learns who owns what and at what stake
without the picture, all motion gated behind `prefers-reduced-motion` including branches appearing
when the threshold drops, and at 375px either readable or an explicit fallback to the written form.
An unreadable tangle at 375px is a failure, not a degraded state.

### V13 — data provenance (FR-033)

**Pass**: the interface states that the ownership data is synthetic and the names fictional.

### V14 — the bounds are disclosed (FR-009, spec edge cases)

**Pass**:
- An owner reached by more than 20 chains shows all of `pathCount` in the row, and the expanded
  breakdown says the chains listed are the largest ones rather than all of them.
- A result at its row cap says so ("showing the first 50"), on the owner list, the search
  results, the compare result and the flags panel.
- The company page states that traversal stops at six steps, so a reader cannot take the result
  as exhaustive.

### V15 to V18 — the ownership diagram

**These four run only if US6 shipped.** The diagram is the one droppable phase, so a build
without it is not failing these scenarios — it is a build in which they do not apply. Say which
in the README rather than leaving them unrun and unexplained. V18 is the one that makes that
claim testable.

### V15 — the diagram says exactly what the list says (SC-014, SC-015, FR-041, FR-043)

On `/company/<cascadia-id>`, switch the owners panel to its diagram form.

**Pass**:
- The intermediate holding two controlling people share is drawn **once**, with two arrows
  leaving it. A reader who has not been told what to look for names that shared entity within
  15 seconds.
- Every entity name and every percentage matches the written chain for the same company at the
  same precision — arrow labels against the per-step stakes, person nodes against the owner
  list's effective percentage. Check at 25% and again at 10%: SC-015 is asserted at every
  threshold, and a label formatted anywhere but `lib/format.ts` will drift at exactly one of
  them.
- People and companies are visually distinct, and the subject company is distinct from the
  entities that own it.

### V16 — switching forms is free, and the arrangement is fixed (SC-016, FR-040, FR-045)

With the network tab open, switch written → diagram → written, then reload the same company at
the same threshold.

**Pass**: switching issues **no request** — both forms read the same cached result — and preserves
the active threshold and the selected person. The written list is unchanged when you return to
it. The reload produces an **identical arrangement**: same nodes at the same coordinates. Two
runs that differ mean a nondeterministic ranker or a randomised tiebreak reached `graphLayout.ts`,
which is FR-045 lost.

Then select a controlling person in each form in turn.

**Pass**: the selection appears in both, that person's chains are emphasised while the rest
recedes but stays visible, and **no node moves** — de-emphasis is a class change, never a
re-layout (FR-046).

### V17 — the compare diagram (SC-017, US6 scenario 6)

Open `/compare` with the four bidders pre-selected and switch to the diagram form.

**Pass**: a reader identifies which two of the four bidders are connected, and through whom, on
first look with no configuration. Each selected company sits at the base; the shared controller
is drawn once with a route to each company it controls; the meeting point Q3 already returned is
marked distinctly; and a bidder sharing nothing is drawn as a **disconnected structure**, never
dropped from the picture.

### V18 — the diagram is deletable (SC-018)

On a scratch branch, delete `components/OwnershipDiagram.tsx`, `lib/graph.ts`,
`lib/graphLayout.ts`, `lib/graph.test.ts`, the toggle in `OwnerList`, the two mounts, and both
diagram dependencies from `package.json`.

**Pass**: `npm run lint && npm run typecheck && npm run build && npm run test` stay green, and
**V1 to V14 all still pass**. Nothing outside US6 may reference the diagram — if the build breaks
or a scenario fails, FR-039's "removing it MUST leave every other requirement still met" has been
violated and the offending coupling is what the scratch branch just found. Throw the branch away
afterwards; the point is the result, not the deletion.

---

## Step 4 — deploy on day one

```bash
vercel   # or connect the GitHub repo in the Vercel dashboard
```

Set `COGNODB_URI`, `COGNODB_USER` and `COGNODB_PASSWORD` in project settings **before** the
first deploy.

**Pass**: the hosted URL serves the app against live CognoDB data, and V1, V2 and V6 pass there
too.

Proving the deploy early is the difference between a build failure being a ten-minute problem
and an hour-46 catastrophe against a mandatory hosted-demo requirement. Keep the instance
running until Wexa responds.

---

## Troubleshooting

| Symptom | Cause |
|---|---|
| DNS error on connect | `COGNODB_URI` host ends in `.cloud`. It must be `.com` — the brief's `.cloud` zone does not exist. |
| `Missing CognoDB credentials` from `npm run seed` | `.env.local` absent. `--env-file-if-exists` reports this instead of `node: .env.local: not found`. |
| `{low, high}` in a response | `disableLosslessIntegers: true` was lost from the driver options. |
| `reduce` returns `264000` | Stakes were seeded as 0–100 integers. They are 0–1 fractions. |
| First request after idle fails, second succeeds | Free-tier pause. Expected — the 503 retry path (R9) covers it. |
| Record counts grow on re-seed | Background generator is not deterministic. See research R11. |
| Background companies rank above the bidders in search | A company was seeded without `isBidder`. Neo4j sorts nulls *first* under `DESC`. Run the `unsafe = 0` check in Step 1. |
| Search feels slow as the dataset grows | The `TEXT` index on `nameLower` is missing, or the query reverted to `toLower(c.name) CONTAINS …`, which no index can serve. `EXPLAIN` the query and look for `NodeByLabelScan`. |
| Test suite green but the queries were never tested | `test.env` / `loadEnv` missing from `vitest.config.ts`; `COGNODB_URI` never reaches Vitest and both query tests skip. See R13. |
| `seed:reset` dies with an out-of-memory error | Teardown is not batched. Use `CALL … IN TRANSACTIONS OF 1000 ROWS` on an autocommit session. |
| A build behaves oddly | Turbopack is the default for `next build`, not just `next dev`. Check that first. |
