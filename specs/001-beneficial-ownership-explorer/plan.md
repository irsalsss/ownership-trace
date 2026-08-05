# Implementation Plan: Beneficial Ownership Explorer

**Branch**: `main` (no feature branch — see note) | **Date**: 2026-08-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-beneficial-ownership-explorer/spec.md`

> **Branch note**: `setup-plan.sh` returned an empty `BRANCH`. The repo is on `main` and the
> feature directory is `001-beneficial-ownership-explorer`. This is a solo 48-hour assignment
> with no reviewers on the git flow, so work proceeds on `main` unless the user asks for a
> branch.

## Summary

Trace who ultimately controls a company through layered corporate structures, at an adjustable
disclosure threshold, showing the multiplication chain rather than hiding it. Three routes
(landing, company detail, compare), five read-only REST route handlers, eight Cypher queries,
one seeded graph.

The technical approach is already largely fixed by `docs/wexa-ai-draft.md` and
`docs/wexa-ai-SCAFFOLD.md`: Next 16 App Router with route handlers holding the Bolt driver, all
Cypher in `lib/queries.ts`, ownership arithmetic performed in Cypher (`reduce` for the chain
product, `sum` for cross-path aggregation, threshold applied *after* summing), hand-written
domain types with thin mappers, one query hook per endpoint for every fetch, React `useState` for
the two pieces of UI state that exist.

What this plan adds on top of those documents is the reconciliation the spec forces:
renumbering the query constants to match `draft.md` §8, extending Q1's projection so each path
element carries `id` and `kind`, putting a `LIMIT` on the three queries that lack one, replacing
the scaffold's provisional flag taxonomy with the three flags the spec actually defines, and
making the background seed generator deterministic so re-seeding is genuinely idempotent.

A review pass over these artifacts then corrected five defects in the design itself, recorded as
R16–R20 and applied to the contracts: Q7's search predicate was unindexable and its
`ORDER BY isBidder DESC` ranked null-valued companies *above* the bidders (Neo4j sorts nulls
first under `DESC`), which fails FR-001 and SC-013 on the seeded dataset only; Q8 was a cartesian
product whose empty-row filler forced a documented exception to Principle IV; Q1 capped rows but
not the chains inside them, and gave the client no true chain count; nothing in the query set
could produce the four bidders the landing chips and compare picker require, while
`ComparisonResult.companies` promised a field no query filled; and six queries paired a `LIMIT`
with a non-total `ORDER BY`, making Q3's meeting point — asserted by name in a validation
scenario — nondeterministic.

## Technical Context

**Language/Version**: TypeScript ^5 (`strict: true`), Node 24.x (22 LTS minimum)

**Primary Dependencies**: Next.js 16.3.0 (App Router, Turbopack default for dev *and* build),
React 19.2.8, Tailwind CSS ^4 (CSS-first, no `tailwind.config.js`), shadcn/ui (ten primitives),
lucide-react, `@tanstack/react-query` ^5.101.4, neo4j-driver ^5.28.3 (pinned to 5.x — CognoDB
documents Bolt 5.0–5.4).
Plus, **US6 only and not installed before it**, `@xyflow/react` ^12.11.2 and `@dagrejs/dagre`
^3.1.0 for the supplementary diagram (T080, R24). They are the first runtime dependencies added
since the scaffold; if US6 is dropped they stay out of `package.json` rather than shipping a
build that installs a diagram library it never imports.

**Storage**: CognoDB (managed Neo4j), free tier c0. Accessed over Bolt through the official
driver only. No ORM, no OGM, no APOC, no GDS.

**Testing**: Vitest ^4.1.10, `environment: 'node'`, `include: ['{lib,scripts}/**/*.test.ts']`,
with `test.env` populated by Vite's `loadEnv` so `.env.local` actually reaches the container-backed
tests (R13 — without it both query tests skip and the suite reports green having proved nothing).
Four tests: percent/boundary arithmetic (T053), Q1 against the Cascadia subgraph (T038), Q4
against the Harborline subgraph (T065), and `lib/graph.test.ts` (T082) over the diagram model —
the fourth is US6-gated and drops with it, and is the only one that needs no database because
`toDiagramModel` is a pure function. No React component tests — jsdom and Testing Library are
denied dependencies.

**Target Platform**: Vercel (hosted demo is a mandatory deliverable), modern browsers, 375px
viewport floor

**Project Type**: Single Next.js web application. Route handlers already run server-side and
hold the driver, so a second app would buy CORS, two deploy targets and two env sets for zero
graded benefit.

**Performance Goals**: owner list, comparison and flag set each under 3 s on the seeded dataset
(SC-007); the threshold slider stays responsive while a request is in flight
(`placeholderData: keepPreviousData`)

**Constraints**: CognoDB c0 is 0.5 vCPU burstable, **256 MB RAM**, 1 GB disk, 200 connections,
and can pause when idle. Drives: every variable-length pattern bounded `*1..6`, every read query
carries a `LIMIT`, driver singleton with `maxConnectionPoolSize: 10`, and a 503 path that is
normal operation rather than an outage. `disableLosslessIntegers: true` is mandatory.

**Scale/Scope**: ~3,000 companies, ~1,200 people, ~60 hand-authored core-scenario nodes.
3 routes, 5 route handlers, 8 queries, 8 feature components plus 4 state components — 9 feature
components if US6 ships, which adds `OwnershipDiagram` and no route, query or endpoint.

*No `NEEDS CLARIFICATION` remain — see [research.md](./research.md) R1–R24.*

## Constitution Check

*GATE: passed before Phase 0. Re-checked after Phase 1 design — result unchanged.*

Gates derived from `.specify/memory/constitution.md` v1.0.0.

### I. Single Source of Truth

| Gate | Design satisfies it |
|---|---|
| All Cypher in `lib/queries.ts` as `Q<n>_*` constants | `contracts/cypher-queries.md` binds all eight there; no route handler, component or seed script holds Cypher. |
| Numbering matches `draft.md` §8 | R1 renumbers the scaffold's drifted Q3–Q6. |
| Percent conversion only in `lib/format.ts` | Every contract shape carries 0–1 fractions; no `percent` field is pre-formatted server-side. |
| `lib/mappers.ts` is the only module seeing a driver record | Contracts define domain shapes only; `read<T>()` already returns `toObject()` rows into `lib/`. |
| Icons re-exported from `lib/icons.ts` | Design pass task; twelve-icon vocabulary from SCAFFOLD §7. |
| Tokens override shadcn's `:root` in `app/globals.css` | R14 orders `shadcn init` before the palette so there is one token system, not two. |
| No barrel files | None planned. |

### II. Reusable Before Bespoke

Ten shadcn primitives cover every screen (SCAFFOLD §4 step 2). No new runtime dependency is
introduced by this plan — every fetch hook goes through the one data-fetching library already in
`package.json`, and the only shared helper the plan adds is `lib/format.ts`, which already
exists. **Pass.**

### III. No Dead Code, No Redundancy

Every type in `data-model.md` §3 is reachable from a contract in `contracts/rest-api.md`, and
every query from a route. The scaffold's unreachable shapes (`PathHop`, `FlagKind`'s
`shared-owner` and `opaque-chain`, the thin `Company`) are **deleted**, not left beside their
replacements. `ComparisonResult.companies` goes with them (R18) — a field no query could fill.
R17 resolves the one piece of dead *data*: `Jurisdiction`, `REGISTERED_IN` and `isOffshore` were
seeded and read by nothing, and Q8 now traverses them. R16 removes a dead *index*, which the
original `company_name` range index was, since no index of that kind can answer `CONTAINS`.
Stubs remain the one allowed exception until their slot is filled, and each still throws or
returns 501. **Pass.**

### IV. Thin Layers, Arithmetic In The Database

| Gate | Design satisfies it |
|---|---|
| Handlers ≈20 lines: params → `read()` → map → return | The five existing handlers are already at that shape; filling them replaces a 501 block with two lines. |
| Ownership arithmetic in Cypher, never TypeScript | `reduce()` for the chain product, `sum()` for aggregation. `multiplyShares()` in `lib/format.ts` exists for tests only and is not called by a route. |
| Mappers convert shapes; must not filter, sort, compute | R2 builds Q1's nested maps inside Cypher precisely so the mappers stay assertions. R19 moves Q8's empty-row filter into Cypher as a list comprehension, so there is **no exception** to this gate anywhere in the design. |
| The query cache owns fetched data, React state owns UI state, no global store | R4 computes the "new at this threshold" badge from two fetched results rather than mirroring a previous result into React state. R8 keeps the threshold and the search string in `useState`. Components reach the cache only through the per-endpoint hooks in `api/`. |

**Pass.**

### V. Query Discipline (NON-NEGOTIABLE)

| Gate | Design satisfies it |
|---|---|
| Parameterised only, official driver | Every query in `contracts/cypher-queries.md` uses `$`-params. No template literal builds a query. |
| Bounded patterns, `LIMIT` everywhere | All `*1..6` (Q5 is `*2..6`). R3 adds the missing limits to Q4, Q6, Q8, **and caps Q1's per-owner `paths` array** — a row limit does not bound a query whose rows carry unbounded lists. R20 pairs every `LIMIT` with a total `ORDER BY`, so no cut is nondeterministic. |
| ≥1 traversal of two hops or more, ≥1 query awkward in SQL | Q1 and Q2, unchanged in shape from `draft.md` §8. |
| Threshold filtering after summing | Q1 and Q2 both filter in the `WITH` *after* `sum()`. Q4 exists to prove it matters. |
| `percent` as a 0–1 fraction, rounding only at render | Enforced in the schema, the contracts and `lib/format.ts`. |
| Constraints before seeding; idempotent `MERGE`; nodes then relationships; `UNWIND` batches | `data-model.md` §1–§2. R11 makes the generator deterministic so `MERGE` is genuinely idempotent. |
| Driver singleton, pool 10, `disableLosslessIntegers` | Already written in `lib/neo4j.ts`; unchanged. |
| Core openCypher only | `labels()`, `nodes()`, `relationships()`, `reduce()`, `collect()`, `size()`. No plugin. |
| Each query run against CognoDB before the next | R15 makes the §5 probe a blocking first task; the per-query obligation is recorded in `contracts/cypher-queries.md` and becomes a task acceptance condition. |

**Pass.**

### VI. Framework Truth Comes From Local Docs

`params` is awaited as a Promise in all three dynamic handlers and the dynamic page — already
correct in the scaffold and preserved in the contracts. Turbopack is the default bundler for
`next build`. Relevant guides in `node_modules/next/dist/docs/` are read before framework code
is written. `AGENTS.md` is committed alongside the work rather than deleted. **Pass.**

### VII. Closed Scope, Complete States

| Gate | Design satisfies it |
|---|---|
| `draft.md` §14 boundary held | No upload, auth, admin, write path, external API. No force-directed graph, and none as a primary view: §14's supplementary-graph clause is used by User Story 6, which FR-038 makes a secondary form of an existing panel and FR-039 gates behind the path breakdown, flags and compare view being finished. R7 resolves "nearest matches" without adding a query; R12 replaces invented flags with specified ones; R24 records the two diagram dependencies and why the three denied graph libraries stay denied. |
| Four states on every data view | `contracts/rest-api.md` maps every error code to a state; `quickstart.md` V9 produces all four on demand. |
| Accessibility floor | `quickstart.md` V12: keyboard-only completion, visible focus, 375px, `prefers-reduced-motion`, `aria-label` on icon-only buttons. |
| `--flag` and `TriangleAlert` reserved | Stated in the design-pass tasks and checked by V12. |

**Pass.**

**Post-Phase 1 re-check**: no design decision in `research.md`, `data-model.md`,
`contracts/` or `quickstart.md` violates a principle. Complexity Tracking is empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-beneficial-ownership-explorer/
├── plan.md                      # This file
├── spec.md                      # Feature specification
├── research.md                  # Phase 0 — R1–R24
├── data-model.md                # Phase 1 — graph schema, seed dataset, domain types
├── quickstart.md                # Phase 1 — run + 18 validation scenarios (V1–V18)
├── contracts/
│   ├── rest-api.md              # Phase 1 — five route handlers
│   └── cypher-queries.md        # Phase 1 — the eight queries, verbatim
├── checklists/
│   └── requirements.md
├── tasks.md                     # Phase 2 — 91 tasks grouped by user story
└── commits.md                   # Phase 2 — 75 commits, owner + gate each (R21, R23)
```

### Source Code (repository root)

Single Next.js app. Import alias `@/*` → repo root; there is no `src/`.
**Bold** = created or substantially rewritten by this feature. Everything else exists.

```text
app/
├── layout.tsx                              **IBM Plex via next/font, replaces Geist wiring;
│                                             footer carries the synthetic-data notice (FR-033)**
├── page.tsx                                **landing: search + four bidder chips**
├── globals.css                             **shadcn :root overridden with SCAFFOLD §7 palette**
├── error.tsx                               **segment error boundary — the DatabaseError state**
├── company/
│   ├── [id]/page.tsx                       **detail: owners → threshold → paths → flags → facts**
│   └── [id]/loading.tsx                    **result-shaped skeleton, not a spinner**
├── compare/page.tsx                        **compare: picker + threshold + shared controllers**
└── api/
    ├── companies/route.ts                  GET  ?q=          → Q7
    ├── companies/[id]/route.ts             GET               → Q8
    ├── companies/[id]/owners/route.ts      GET  ?threshold=  → Q1
    ├── companies/[id]/flags/route.ts       GET  ?threshold=  → Q4+Q5+Q6
    └── compare/route.ts                    POST              → Q2 + Q3 per owner

api/                                        **one query hook per route handler above — the
│                                             only callers of useQuery, and the only place a
│                                             URL is spelled out client-side**
├── useFetchCompanies.ts                    GET  /api/companies?q=          → Q7
├── useFetchCompany.ts                      GET  /api/companies/[id]        → Q8
├── useFetchOwners.ts                       GET  …/owners?threshold=        → Q1
├── useFetchFlags.ts                        GET  …/flags?threshold=         → Q4+Q5+Q6
└── useFetchComparison.ts                   POST /api/compare               → Q2 + Q3 per owner

hooks/                                      **shared client hooks, one per file**
└── useDebounce.ts                          **the 250 ms search debounce (R8)**

components/
├── QueryProvider.tsx                       **the one QueryClient, created inside useState so
│                                             it is never shared across server requests**
├── SearchInput.tsx                         **debounced, ≥2 chars**
├── ExampleChips.tsx                        **four labelled bidders**
├── OwnerList.tsx                           **ranked, "new at this threshold" badge,
│                                             row cap + bounded-traversal footnote (FR-009)**
├── PathBreakdown.tsx                       **the signature element — ledger tape**
├── ThresholdSlider.tsx                     **5%–50%, default 25%**
├── FlagPanel.tsx                           **the only place --flag / TriangleAlert appear**
├── CompanyFacts.tsx                        **jurisdiction, year, status, directors, holders**
├── CompanyPicker.tsx                       **2–4 selection, bidders pre-selected**
├── OwnershipDiagram.tsx                    **US6 only — supplementary form of the owners
│                                             panel and the compare view. Library defaults
│                                             for drag, pan, zoom and free positioning are
│                                             switched off, not inherited (FR-045, FR-046)**
├── ui/                                     **ten shadcn primitives**
└── states/                                 **Loading / Empty / NotFound / DatabaseError**

lib/
├── neo4j.ts                                driver singleton + read()  — done
├── errors.ts                               driver error → HTTP status — done
├── query.ts                                **fetcher, FetchError, describeFetchError and the
│                                             503-only retry policy, applied once at the root**
├── format.ts                               percent helpers + the id→search-fragment
│                                           **helper the not-found state needs (R7)**
├── bidders.ts                              **BIDDERS: the four, with their chip copy.
│                                           scripts/seed/core.ts imports it (R18)**
├── queries.ts                              **all eight queries, renumbered to draft.md §8**
├── types.ts                                **reconciled against the real projections**
├── mappers.ts                              **seven mappers, shape assertions only**
├── icons.ts                                **twelve-icon vocabulary**
├── graph.ts                                **US6 only — toDiagramModel(): chains → node and
│                                             edge set, one node per entity however many
│                                             chains cross it. Reads the already-fetched result;
│                                             adds no query and no request (FR-040, FR-041)**
├── graphLayout.ts                          **US6 only — dagre behind one module, fixed
│                                             rankdir/ranker/dimensions. Same model in, same
│                                             coordinates out (FR-045)**
└── utils.ts                                **cn(), written by shadcn init**

scripts/
├── seed.ts                                 entry point, --reset       — done
└── seed/
    ├── constraints.ts                      **constraint + index DDL**
    ├── core.ts                             **the ~60 scenario nodes, reads like prose**
    └── background.ts                       **deterministic generator, seeded LCG**

components.json                             **written by shadcn init**
README.md                                   **use case, why-a-graph-database, diagram, queries, screenshots**
```

**Structure Decision**: single Next.js App Router project, essentially as
`docs/wexa-ai-SCAFFOLD.md` §5 lays it out. The three structural rules the tree encodes — all
Cypher in one file, thin route handlers, mappers as the only record-aware module — are the ones a
reviewer will be walked through, so nothing here erodes them.

**Amended after v1.0.0**: `api/` and `hooks/` are two top-level directories SCAFFOLD §5 does not
list. `api/` deliberately mirrors `app/api/` name for name, so a route handler and the hook that
calls it are found together; the cost is two directories called `api` in one repo, which was
accepted knowingly rather than overlooked. `hooks/` exists so that no custom hook is ever defined
inside a component file.

## Implementation Sequence

Follows `draft.md` §16 build order. Cut from the bottom, never the top.

This table is the **coarse** order. Its executable form is
[`commits.md`](./commits.md): 75 commits, each with its task set, its owning agent and its gate
(R21). `tasks.md` sits between the two — 91 tasks, grouped by user story. Read them as one
document at three resolutions: item → commit → task.

| # | Work | Gate before moving on |
|---|---|---|
| 0 | CognoDB §5 probe + `PING` through `read()` (R15) | `product = 0.2` on CognoDB, not the container |
| 1 | **Deploy the empty shell to Vercel with all three env vars set** | The hosted URL serves the scaffold page |
| 2 | `scripts/seed/constraints.ts`, `lib/bidders.ts`, `core.ts`, `background.ts`; seed CognoDB | Re-seed leaves counts unchanged (SC-010) |
| 3 | Q1 + Q7 in `lib/queries.ts`, types, mappers | Both verified against CognoDB; Q7 puts the four bidders first **on the full 3,000-company dataset**, not on a hand-made subgraph (R16) |
| 4 | Search, detail and owners route handlers | Q1 returns Cascadia at 0.399 over the wire |
| 5 | `shadcn init` + ten primitives, palette, IBM Plex, `lib/icons.ts` (R14) | One element on `--primary`, one on `--flag` |
| 6 | Landing page: search + chips | V1, V11 |
| 7 | Company page: `OwnerList` + `PathBreakdown` | V2 |
| 8 | `ThresholdSlider` + "new at this threshold" (R4) | V4, V5 |
| 9 | Q2 + Q3, compare route, compare page | V6, V7 |
| 10 | Q4 + Q5 + Q6, flags route, `FlagPanel` | V3, V8 |
| 11 | Register facts panel — jurisdiction, year, status, directors with roles, direct shareholders | FR-025, Story 5 scenario 3 |
| 12 | Four-state **checkpoint** across every view — search, owners, compare and flags — plus the cap and bounded-traversal disclosures | V9, V14 |
| 13 | Re-verify against the live hosted URL | V1/V2/V6 pass on Vercel against live CognoDB |
| 14 | README: use case, why-a-graph-database, Mermaid diagram, queries explained, screenshots, provenance, c0 note | `draft.md` §13 checklist complete |
| 15 | Screen recording | Mandatory deliverable |
| 16 | **Supplementary ownership diagram** — the only droppable item on this table | V15–V18; SC-018 passes with the diagram deleted |

Four corrections to the order this table originally carried:

- **Deploying is item 1, not item 10.** The constitution and `CLAUDE.md`'s definition of done
  both make a successful deploy of the shell a day-one task; scheduling it tenth contradicted
  the document the plan is gated against. Item 13 is the *re-verification* against live data,
  which is what item 10 was really describing.
- **Flags moved ahead of "all four states".** They sat at item 13, after the states pass, after
  the README and after the recording. A states pass cannot cover a view that does not exist, and
  `research.md` R13 makes Q4 one of the four tests, so the flags panel was simultaneously
  droppable and load-bearing.
- **Register facts moved ahead of the README and the recording.** They sat last, at item 15,
  behind both mandatory deliverables — which meant the graded screenshots and the screen
  recording would have been produced against a company page with no facts panel, then silently
  contradicted by the panel landing afterwards. `tasks.md` already places US5 (T066, T067) in
  Phase 7, before T077's README and T079's recording; this table now agrees with it. Register
  facts are still the *first* of the stories to drop — dropping and shipping-late are different
  decisions, and only the first one is cheap.
- **Item 12 is a checkpoint, not a phase.** Its commits ship inside the stories they belong to —
  C31 with US1, C38 with US2, C51 with US4 — because a view's four states are written by the
  commit that creates the view, not swept up afterwards. What item 12 actually gates is the
  cross-view audit (C55, C56) plus the confirmation that all four states exist on all four data
  views, including the flags panel, whose own fetch has its own loading, empty, not-found and
  503 paths.

If the schedule slips the drop order is 16, then 11, then 10, then 8. Items 7, 9, 13, 14 and 15
are never dropped — they are either the product itself or explicitly mandatory. Item 16 leads
because `draft.md` §14 already treats the diagram as conditional and SC-018 proves nothing else
depends on it; FR-039 also allows no other order, since it gates the diagram on FR-001 to FR-026
and cutting item 11, 10 or 8 while keeping 16 ships a build that violates it. Dropping item 10
also drops R13's Q4 test and quickstart V3's flag half; dropping item 16 drops T082's test, both
new dependencies and V15–V18. Say so in the README rather than leaving the artifacts claiming
coverage that was cut. In commit terms that is C66–C75, then C53–C54, then C45–C52, then
C39–C44 — whole commits not written, rather than a merge unpicked.

### Ownership

Two agents, split by **who owns the file** rather than who has an opinion about it (R23).

| Agent | Owns | Commits |
|---|---|---|
| `/ui-ux-pro-max` | design system, the ten primitives, every visual component, in-component copy, the accessibility and 375px passes | 23 |
| `/senior-fe-engineer` | Cypher, mappers, route handlers, page wiring, the `api/` query hooks, seed scripts, tests, build gates, README | 52 |

The standing brief for `/ui-ux-pro-max` — build to the visual standard of a current AI-company
product surface, and keep every primitive in `components/ui/` — is written once in
`commits.md` and inherited by all 23 UI commits. It operates inside three constraints it does
not get to reinterpret: the amber rule (`--flag` and `TriangleAlert` on red flags and nowhere
else), no dark mode, and the denied-dependency list. A modern surface that spends amber on a
hover state has broken the one thing `FlagPanel` exists for.

The two skills have opposite failure modes, which is the whole reason for naming an owner per
commit: `ui-ux-pro-max` left to wire data reaches for a state library or mirrors server data into
React state (Principle IV); `senior-fe-engineer` left to design ships shadcn defaults, which is
the "looks like every other take-home" outcome. `CLAUDE.md`'s hand-off table already draws this
line for the scaffold phase — this extends it to the whole build.

Where a commit needs both halves, it goes to the agent holding the harder-to-reverse one. C41
("new at this threshold") renders as a badge but is a set difference against the 0.25 baseline,
so it is `senior-fe-engineer`.

## Complexity Tracking

No Constitution Check violations. Table intentionally empty.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
