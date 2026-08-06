# Tasks: Beneficial Ownership Explorer

**Input**: Design documents from `/specs/001-beneficial-ownership-explorer/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md` (R1–R24), `data-model.md`,
`contracts/rest-api.md`, `contracts/cypher-queries.md`, `quickstart.md`,
`.specify/memory/constitution.md` v1.0.0

**Commits and ownership**: these 91 tasks are grouped into 75 commits in
[`commits.md`](./commits.md), each with one gate (R21). Every task below ends with its commit id
and its owning agent, in the form **C19** · `/senior-fe-engineer`. Read `commits.md` for the
delivery order and the standing briefs; read this file for what each task actually does.

`/ui-ux-pro-max` owns 23 commits: the design system, the ten primitives, every visual component,
in-component copy, and the accessibility and 375px passes. `/senior-fe-engineer` owns the other
52: Cypher, mappers, route handlers, page wiring, the `api/` query hooks, seed scripts, tests, gates and the README.
The line is who owns the file, not who has an opinion about it (R23).

**Tests**: four tests, all requested. `plan.md` Technical Context and research R13 name three —
`lib/format.test.ts` (boundary arithmetic), `lib/queries.test.ts` Q1 (Cascadia),
`lib/queries.test.ts` Q4 (Harborline). T082 adds the fourth, `lib/graph.test.ts`, because the
diagram introduces the only non-trivial arithmetic-adjacent logic that lives in TypeScript rather
than in Cypher: collapsing chains into a node and edge set without drawing an entity twice
(FR-041). **No React component tests** — jsdom and Testing Library are denied dependencies.

**Organization**: grouped by user story. US1 alone is a shippable product.

> **Amended after v1.0.0 — the client data layer moved.** Every `[X]` task below records what
> that task did at the time it was completed, and is left as written: T013 really did create
> `lib/swr.ts`, and C12 really was committed under that name. Since v1.0.0 the app fetches through
> `@tanstack/react-query` instead, so when reading these entries substitute:
>
> | Task text says | Now reads |
> |---|---|
> | `lib/swr.ts` | `lib/query.ts` — same fetcher, same `FetchError`, same 503-only retry at 2 s / 4 s / 8 s |
> | `onErrorRetry` | `retry` + `retryDelay` on the root `QueryClient`, set once in `queryClientConfig` |
> | "fetch … with SWR" | call the endpoint's hook in `api/`; components no longer name URLs |
> | `keepPreviousData: true` | `placeholderData: keepPreviousData` |
> | a null SWR key | `enabled: false` — note this **keeps** cached data rather than clearing it (R4) |
>
> The 250 ms search debounce T030 describes also moved out of `SearchInput.tsx` into
> `hooks/useDebounce.ts`. Nothing about the behaviour these tasks specify has changed; only where
> it is written. `plan.md`, `research.md`, `quickstart.md` and `contracts/rest-api.md` describe the
> current system directly and were updated in place.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelisable — different file, no dependency on an incomplete task.
- **[Story]**: `[US1]`–`[US6]`, mapping to `spec.md` priorities P1–P6.
- Every task names its file path.

## Path Conventions

Single Next.js App Router project, import alias `@/*` → repo root. There is no `src/`.
Paths below are repo-root relative, exactly as `plan.md` § Project Structure lays them out.

## Standing rules for every task below

1. **All Cypher lives in `lib/queries.ts`.** Not in a route handler, not in a component, not in
   a seed script. Copy each query **verbatim from `contracts/cypher-queries.md`**, never from
   `docs/wexa-ai-draft.md` §8 — the draft is wrong in five places (R16, R19, R3, R20).
2. **Every query is verified against CognoDB before the next one is written** (Principle V,
   R15). The verification tasks below are acceptance conditions, not optional checks.
3. **`lib/queries.ts` and `lib/mappers.ts` are each one file**, so tasks touching them are
   never marked `[P]` against each other.
4. Shares are 0–1 fractions everywhere; percent conversion happens once, in `lib/format.ts`.
5. `params` is a `Promise` in every dynamic route handler and dynamic page (Principle VI).
6. **Every route handler wraps its body in `try/catch` and returns `errorResponse(err)`**, so the
   CognoDB-paused case surfaces as 503 rather than 500 (FR-030, R9). Stated once here rather than
   repeated on T027, T028, T029, T044 and T061.

## Requirements with no task, and why

Three functional requirements are satisfied by the shape of the repo rather than by work, so
they carry no task. They are listed here because a blank row in a coverage check reads exactly
like a miss, and the next person to audit this file should not have to re-derive the answer.

| Requirement | Satisfied by | What would break it |
|---|---|---|
| **FR-004** — exactly three destinations | The route tree: `app/page.tsx`, `app/company/[id]/page.tsx`, `app/compare/page.tsx`. No fourth page is planned and none is in scope (`draft.md` §14). | Adding a page. |
| **FR-031** — read-only, no write path | All five route handlers are `GET` except `/api/compare`, which is `POST` only because the input is a list. No handler writes, and the driver is reached through `read()` alone. `scripts/seed.ts` keeps its own `executeWrite` local to `scripts/` rather than importing a shared writer, so `lib/neo4j.ts` exports no write path at all. | A handler calling `session.executeWrite`, or a sixth handler. Also: **adding a `write()` beside `read()` in `lib/neo4j.ts`** — the tempting shortcut when a console probe or an ad-hoc fixture needs writing. Probes go in the CognoDB console, throwaway writers go in `scripts/`. |
| **FR-037** — connection config from the environment | Already true in the scaffold: `lib/neo4j.ts` reads `COGNODB_*` from `process.env` and throws a named error when absent, `.env.example` is committed with empty values, and `.gitignore` carries `.env*` with a `!.env.example` negation. T004 sets the same three in Vercel. | A credential literal in any file, or a `NEXT_PUBLIC_` prefix on one. |

FR-032 is the fourth requirement of this kind — `lib/format.ts` already exists — but it is
enforced across files a design pass will write, so it gets an audit in T072 rather than a note
here.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: prove the database and the deploy target before writing anything that depends on
them, then land the design system in the order that avoids doing it twice.

- [X] T001 Run **both** `quickstart.md` Step 0 probes **against CognoDB** (not the local container), in the CognoDB console — they are multi-statement scripts that write, so neither can go through `read()`. Confirm `nodes = ['a','b','c']`, `product = 0.2` from the first; from the second confirm exactly two rows with `cycleIds` `['a1','b1','c1','a1']` then `['a1','b2','c2','a1']`, stable across a re-run, and `leftover = 0` after teardown. The second probe is what de-risks Q5 before `core.ts` exists: it proves `ORDER BY` on a list value orders deterministically on this Cypher version, that `DISTINCT nodes(path)` collapses parallel edges, and that two same-named loops survive as two rows (R20, FR-023). Record both results in `README.md` under a "Compatibility" note. **Blocking — nothing else starts until this passes** (R15, plan Implementation Sequence item 0) — **C01** · `/senior-fe-engineer`
- [X] T002 Add `PING` (`RETURN 1 AS ok`) to `lib/queries.ts` and run it through `read()` against CognoDB with the throwaway command in `quickstart.md` Step 0; confirm `[ { ok: 1 } ]` and **not** a `{low, high}` object, which would mean `disableLosslessIntegers: true` was lost from `lib/neo4j.ts` — **C01** · `/senior-fe-engineer`
- [X] T003 [P] Add `env: loadEnv(mode, process.cwd(), '')` and the `defineConfig(({ mode }) => …)` signature to `vitest.config.ts` so `.env.local` reaches Vitest; without it both query tests skip and `npm run test` reports green having proved nothing (R13) — **C02** · `/senior-fe-engineer`
- [X] T004 Push the repo to GitHub, connect Vercel, set `COGNODB_URI` / `COGNODB_USER` / `COGNODB_PASSWORD` in project settings, and land one successful deploy of the empty shell (plan Implementation Sequence item 1, SCAFFOLD §11 definition of done) — **C03** · `/senior-fe-engineer` — done by the maintainer. `github.com/irsalsss/ownership-trace`, public; hosted at **https://ownership-trace.vercel.app/**. The env vars are confirmed working transitively: the first hosted run reached the diagram and threw a *client* error (React #185), which is only possible if the owners fetch had already returned data over Bolt.
- [X] T005 Run `npx shadcn@latest init` with base colour **Neutral**; this writes `components.json` and `lib/utils.ts` (`cn()`) and rewrites `app/globals.css`, so it must run **before** the palette (R14). Leave `aliases.ui` at shadcn's default so primitives land in `components/ui/` (R22) — **C04** · `/ui-ux-pro-max`
- [X] T006 Run `npx shadcn@latest add button input slider badge card skeleton separator collapsible checkbox alert` to populate `components/ui/` with the ten primitives, replacing its `.gitkeep` — **C05** · `/ui-ux-pro-max`
- [X] T007 Apply the SCAFFOLD §7 palette in `app/globals.css`, overriding shadcn's `:root` and adding `--flag` / `--flag-foreground` / `--flag-surface`; delete create-next-app's `prefers-color-scheme: dark` block and leave shadcn's `.dark` block untouched and never toggled — **C06** · `/ui-ux-pro-max`
- [X] T008 [P] Replace the Geist wiring in `app/layout.tsx` with IBM Plex Sans and IBM Plex Mono via `next/font`, and add the footer carrying the synthetic-data notice (FR-033, V13) — **C07** · `/ui-ux-pro-max`
- [X] T009 [P] Create `lib/icons.ts` re-exporting the twelve-icon vocabulary from `lucide-react`; `TriangleAlert` is reserved for flags and is exported as such — **C08** · `/ui-ux-pro-max`

**Checkpoint**: CognoDB reachable, hosted shell live, design system in place, Vitest can see `.env.local`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the types, the constant, the seeded graph and the four state components that every
user story reads from.

**⚠️ CRITICAL**: no user story work begins until T017 has seeded CognoDB and proved idempotency.

- [X] T010 Rewrite `lib/types.ts` to the shapes in `data-model.md` §3: `NodeKind`, `PathNode`, `OwnershipPath`, `BeneficialOwner`, `CompanySummary`, `Director`, `Shareholder`, `Company`, `FlagKind`, the `Flag` discriminated union, `SharedOwner`, `ComparisonResult`. **Delete** `PathHop`, the `'shared-owner'` / `'opaque-chain'` flag kinds, the thin `Company`, and `ComparisonResult.companies` — they are replaced, not left beside their replacements (R2, R12, R18, Principle III) — **C09** · `/senior-fe-engineer`
- [X] T011 [P] Create `lib/bidders.ts` exporting the `Bidder` interface and `BIDDERS`: Cascadia Infrastructure LLC (DE), Harborline Construction Group Inc (WA), Summit Ridge Builders LLC (NV), Delta Civil Works Inc (OR), each with its editorial `hook` for the landing chip (R18, FR-002) — **C10** · `/senior-fe-engineer`
- [X] T012 [P] Extend `lib/format.ts` with the id→search-fragment helper the not-found state needs: strip a leading `c-` / `p-`, split on `-`, take the longest segment, and return null when it is shorter than two characters (R7) — **C11** · `/senior-fe-engineer`
- [X] T013 [P] Create `lib/swr.ts` exporting the shared `fetcher` and an `onErrorRetry` that retries **only** on 503, at 2 s / 4 s / 8 s, three attempts maximum; 400 and 404 never retry (R9) — **C12** · `/senior-fe-engineer`
- [X] T014 Write `scripts/seed/constraints.ts` with the DDL from `data-model.md` §1: unique constraints on `Company.id`, `Person.id`, `Jurisdiction.code`, and a **`TEXT INDEX`** on `Company.nameLower` — a range index cannot serve `CONTAINS` and would be dead code sitting on a full label scan (R16) — **C13** · `/senior-fe-engineer`
- [X] T015 Write `scripts/seed/core.ts` — the ~60 hand-authored nodes covering all nine FR-028 patterns from `data-model.md` §2 Layer 1, importing `BIDDERS` from `lib/bidders.ts` rather than restating the four companies. Every company gets `nameLower`, `isBidder`, `status` and a `REGISTERED_IN` edge; every `OWNS.percent` is a 0–1 fraction. Chains must run through **both** people and companies as intermediate holders, because FR-010 is proved by the data or not at all. It must read like prose — **C14** · `/senior-fe-engineer`
- [X] T016 Write `scripts/seed/background.ts` — ~3,000 companies and ~1,200 people from word lists via a **seeded LCG with a fixed constant at the top of the file**; no `Math.random()`, or re-seeding doubles the graph while appearing idempotent because it uses `MERGE` (R11). Generated nodes never touch a core-scenario node, and every one still gets `nameLower`, `isBidder: false` and a `REGISTERED_IN` edge — **C15** · `/senior-fe-engineer`
- [X] T017 Run `npm run seed` against CognoDB, then run the three `quickstart.md` Step 1 checks — this is where FR-027's repeatable load is proved: record counts unchanged after a second seed (SC-010), `unsafe = 0` for `isBidder IS NULL OR nameLower IS NULL` (R16), and `seed:reset` batched via `CALL … IN TRANSACTIONS OF 1000 ROWS` on an **autocommit** session in `scripts/seed.ts` — **C16** · `/senior-fe-engineer`
- [X] T018 [P] Create the four state components in `components/states/`: `LoadingState.tsx` (result-shaped skeleton, never a spinner), `EmptyState.tsx` (offers a next action), `NotFoundState.tsx` (renders nearest matches), `DatabaseErrorState.tsx` (plain explanation plus a working retry, no stack trace, no connection string, no raw driver code — FR-029, FR-030) — **C17** · `/ui-ux-pro-max`
- [X] T019 [P] Create `app/error.tsx` as the segment error boundary rendering `DatabaseErrorState` — **C18** · `/ui-ux-pro-max`

**Checkpoint**: CognoDB holds the full seeded graph, types are reconciled, states exist. User stories can begin.

---

## Phase 3: User Story 1 — Find who really controls a company (Priority: P1) 🎯 MVP

**Goal**: search a company, open it, read a ranked list of the people who ultimately control it,
and expand any one of them to see every ownership chain with its multiplication written out.

**Independent Test**: search "Cascadia", open the company, confirm **Robert Chen** at **39.9%**
marked as reached by 2 paths; expand him and confirm two chains rendering `0.80 × 0.60 × 0.55 =
26.4%` and `0.45 × 0.30 = 13.5%`, summing to the displayed total (quickstart V1, V2, V11).

### Implementation for User Story 1

- [X] T020 [US1] Add `Q7_SEARCH_COMPANIES` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md` — `c.nameLower CONTAINS toLower($q)`, `coalesce(c.isBidder, false)` on **both** the projection and the sort, `ORDER BY … DESC, c.name`, `LIMIT 20` — **C19** · `/senior-fe-engineer`
- [X] T021 [US1] Verify `Q7_SEARCH_COMPANIES` from `lib/queries.ts` against CognoDB **on the full 3,000-company dataset**: a two-character fragment returns matches, all four bidders sort first, and the cost is **measured** rather than read off a plan — CognoDB has no `TEXT` index kind and `EXPLAIN` returns no plan rows there (R25), so the evidence is ~740 ms for a two-character fragment over 3,022 companies. Both of Q7's corrected defects are invisible on a small graph and decisive on this one (R16, SC-013) — **C19** · `/senior-fe-engineer`
- [X] T022 [US1] Add `Q1_BENEFICIAL_OWNERS` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md`: `reduce` for the chain product, `ORDER BY pathPercent DESC` **before** the aggregation, `sum()` then `WHERE effective >= $threshold` **after** it, node maps carrying `id`/`name`/`kind`, `size(allPaths) AS pathCount`, `allPaths[0..20] AS paths`, `ORDER BY effective DESC, name`, `LIMIT 50`. This one query is FR-005 to FR-008 and FR-010 — the `kind` on each node map is the *only* place a chain distinguishes a person from a company, and it never changes the arithmetic (R2, R3, R20) — **C20** · `/senior-fe-engineer`
- [X] T023 [US1] Verify `Q1_BENEFICIAL_OWNERS` from `lib/queries.ts` against CognoDB: Cascadia returns Robert Chen at `effective ≈ 0.399` with `pathCount = 2` and two paths at `0.264` and `0.135`; confirm `effective` is summed over every path and not over the 20-chain slice. Run it once against the circular company too — it must return rather than hang, which is FR-011 for the owners path (Story 1 scenario 5) — **C20** · `/senior-fe-engineer`
- [X] T024 [US1] Add `Q8_COMPANY_DETAIL` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md`: `OPTIONAL MATCH` on `REGISTERED_IN`, then directors collected **before** shareholders are expanded, the empty-row filter as a `[x IN ds WHERE x.name IS NOT NULL]` list comprehension inside Cypher, `LIMIT 1` (R17, R19) — **C21** · `/senior-fe-engineer`
- [X] T025 [US1] Verify `Q8_COMPANY_DETAIL` from `lib/queries.ts` against CognoDB on a company with several directors **and** several shareholders: exactly one row, `jurisdictionName` populated, no cartesian blow-up. This defect only appears when both sides are non-trivial (R19) — **C21** · `/senior-fe-engineer`
- [X] T026 [US1] Implement `toCompanySummary`, `toBeneficialOwner` and `toCompany` in `lib/mappers.ts` as pure shape assertions over `Record<string, unknown>`. They must not filter, sort or compute — Q1 and Q8 already did that in Cypher, and a `.filter()` appearing here is the signal a query stopped doing its job (Principle IV, R19) — **C22** · `/senior-fe-engineer`
- [X] T027 [P] [US1] Fill `app/api/companies/route.ts`: trim `q`, return `[]` without touching the database when it is shorter than 2 characters, else `read(Q7_SEARCH_COMPANIES, { q })` → `toCompanySummary` → `CompanySummary[]`; wrap in `try/catch` with `errorResponse(err)` — **C23** · `/senior-fe-engineer`
- [X] T028 [P] [US1] Fill `app/api/companies/[id]/route.ts`: `await params`, `read(Q8_COMPANY_DETAIL, { companyId: id })`, `404 NOT_FOUND` when no row, else `toCompany` → `Company` — **C24** · `/senior-fe-engineer`
- [X] T029 [P] [US1] Fill `app/api/companies/[id]/owners/route.ts`: `await params`, parse `threshold` defaulting to `0.25` and `400` it when not a finite number in `[0, 1]`, `read(Q1_BENEFICIAL_OWNERS, { companyId: id, threshold })` → `toBeneficialOwner` → `BeneficialOwner[]`. An empty array is a valid result, never a 404 — **C25** · `/senior-fe-engineer`
- [X] T030 [P] [US1] Create `components/SearchInput.tsx` — controlled `useState`, 250 ms debounce before SWR fetches, minimum two characters, results showing name and jurisdiction with bidders first (R8, FR-001) — **C26** · `/ui-ux-pro-max`
- [X] T031 [P] [US1] Create `components/ExampleChips.tsx` rendering the four `BIDDERS` as one-click entry points, each labelled with its editorial `hook` (FR-002) — **C26** · `/ui-ux-pro-max`
- [X] T032 [P] [US1] Create `components/PathBreakdown.tsx` — the signature element. Indented ledger tape, one line per hop with its stake, `User` / `Building2` glyph driven by `PathNode.kind`, then the multiplication written out and totalled. Digits stay aligned; indentation survives at 375px (FR-008, SC-002) — **C27** · `/ui-ux-pro-max`
- [X] T033 [US1] Create `components/OwnerList.tsx` — ranked by `effective` descending, each row carrying name, percentage via `lib/format.ts`, and the "reached by N chains" figure from **`pathCount`, never `paths.length`**; rows expand into `PathBreakdown` (depends on T032) — **C28** · `/ui-ux-pro-max`
- [X] T034 [US1] Write `app/page.tsx` — the contract scenario in one line, `SearchInput`, `ExampleChips`; selecting a result or a chip opens `/company/[id]` (FR-002, FR-003) — **C29** · `/senior-fe-engineer`
- [X] T035 [US1] Write `app/company/[id]/page.tsx` — `await params`, fetch owners and detail with SWR through `lib/swr.ts`, render the beneficial owners panel **above every other panel** (FR-026) — **C30** · `/senior-fe-engineer`
- [X] T036 [P] [US1] Create `app/company/[id]/loading.tsx` — a skeleton shaped like the owner list, not a spinner (FR-029) — **C30** · `/senior-fe-engineer`
- [X] T037 [US1] Wire all four states across the search results and the owner list in `app/page.tsx` and `app/company/[id]/page.tsx`. The empty state differs per view and must not be shared: **search** has no threshold, so it says nothing matched and prompts a shorter fragment, with the example chips still reachable; **the owner list** names the current threshold and offers a specific lower one as the next action. Not-found calls `/api/companies?q=<fragment>` via the `lib/format.ts` helper and renders nearest matches beside the chips; 503 renders the retry state (R7, FR-029, spec edge cases) — **C31** · `/senior-fe-engineer`
- [X] T038 [US1] Add the Q1 test to `lib/queries.test.ts` — Cascadia subgraph, asserting `effective ≈ 0.399` and two paths at `0.264` and `0.135`, guarded by `describe.skipIf(!process.env.COGNODB_URI)` with a log line stating why it skipped (R13) — **C32** · `/senior-fe-engineer`

**Checkpoint**: US1 is a usable product on its own — search, owners, visible arithmetic. Deployable MVP.

---

## Phase 4: User Story 2 — Compare the bidders for shared control (Priority: P2)

**Goal**: select two to four companies and learn which people control more than one of them,
with the effective stake in each and the entity where the chains meet.

**Independent Test**: open `/compare` with no configuration and confirm the four bidders
pre-selected, **Robert Chen** reported across Cascadia and Summit Ridge with a percentage in
each, and **Meridian Asset Group** named as the meeting point (quickstart V6, V7).

### Implementation for User Story 2

- [X] T039 [US2] Add `Q2_SHARED_OWNERS` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md`: `UNWIND $companyIds`, `sum()` then threshold, `size(holdings) >= 2`, `ORDER BY size(holdings) DESC, name`, `LIMIT 10` (lowered from 20 because the route issues one Q3 per row against a pool of 10 — R3, R6) — **C33** · `/senior-fe-engineer`
- [X] T040 [US2] Verify `Q2_SHARED_OWNERS` from `lib/queries.ts` against CognoDB with the four bidder ids: Robert Chen returns with two holdings at `0.399` and `0.2912` — **C33** · `/senior-fe-engineer`
- [X] T041 [US2] Add `Q3_MEETING_POINT` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md`: `WITH DISTINCT n, c` before `count(c)`, `n.id` projected, `ORDER BY reach DESC, name`, `LIMIT 5` — **C34** · `/senior-fe-engineer`
- [X] T042 [US2] Verify `Q3_MEETING_POINT` from `lib/queries.ts` against CognoDB for Robert Chen over the bidder set: row zero is **Meridian Asset Group** with `reach = 2`, and it is the same entity on repeated runs — the route reads row zero, so a dropped tiebreak makes V6 a coin flip (R20) — **C34** · `/senior-fe-engineer`
- [X] T043 [US2] Implement `toSharedOwner` in `lib/mappers.ts` returning `SharedOwner` with `holdings`; `meetingPoint` is merged in by the route — **C35** · `/senior-fe-engineer`
- [X] T044 [US2] Fill `app/api/compare/route.ts`: read `companyIds` (**not `ids`**), **deduplicate first**, then require 2 to 4 distinct entries or `400` (`MAX_COMPANIES` becomes 4, not 5); parse optional `threshold` defaulting to `0.25` and `400` it when not a finite number in `[0, 1]`, exactly as T029 does — the rule lives in `contracts/rest-api.md` § Common and applies to every endpoint that takes one; `read(Q2_SHARED_OWNERS, { companyIds, threshold })`, then one `Q3_MEETING_POINT` per shared owner via `Promise.all`, taking row zero or `null`; return `{ sharedOwners }` with **no `companies` echo** (R5, R6, R18) — **C36** · `/senior-fe-engineer`
- [X] T045 [P] [US2] Create `components/CompanyPicker.tsx` — 2 to 4 selection, initialised from `BIDDERS`, refusing to run below two with an explanation rather than an error (FR-017, Story 2 scenario 5) — **C37** · `/ui-ux-pro-max`
- [X] T046 [US2] Write `app/compare/page.tsx` — picker, results listing each shared controller with their per-company percentages and the named meeting point linked by `meetingPoint.id` (FR-018, FR-023) — **C38** · `/senior-fe-engineer`
- [X] T047 [US2] Wire the four states on the compare view in `app/compare/page.tsx`; `sharedOwners: []` renders as a definite "no shared control found" finding, not an error and not a blank screen (FR-019, V7) — **C38** · `/senior-fe-engineer`

**Checkpoint**: US1 and US2 both work independently.

---

## Phase 5: User Story 3 — Move the disclosure threshold (Priority: P3)

**Goal**: drag the threshold between 5% and 50% and watch previously hidden owners appear,
marked as newly visible, without the list flashing empty mid-drag.

**Independent Test**: on Harborline, lower the threshold below 25% and confirm at least one
additional owner appears with a "new at this threshold" badge, the 24.2% owner among them, and
the previous result stays on screen throughout the drag (quickstart V4, V5).

### Implementation for User Story 3

- [X] T048 [P] [US3] Create `components/ThresholdSlider.tsx` on shadcn's `slider` — range 5% to 50%, default 25%, value held in `useState` and **never** in a URL search param or SWR (R8, FR-012) — **C39** · `/ui-ux-pro-max`
- [X] T049 [US3] Mount `ThresholdSlider` in `app/company/[id]/page.tsx` **directly below the beneficial owners panel and above the chain breakdowns** — that position is FR-026's "then the threshold control governing them", and it is the only reason the control reads as governing the list rather than the page. Hold its value in one `useState` on the page and key the owners fetch on it with `keepPreviousData: true`, so the list re-ranks instead of flashing empty while a request is in flight. **That same state value is the one the flags fetch keys on in T063** — FR-013 governs both panels, and one `useState` on the page is what keeps them from disagreeing about the active threshold (FR-013, FR-026, Story 3 scenario 3) — **C40** · `/senior-fe-engineer`
- [X] T050 [US3] Add the "new at this threshold" badge to `components/OwnerList.tsx`, computed as a client-side set difference between the active-threshold SWR result and a second fetch keyed at the fixed `0.25` baseline; no badge can appear when `threshold >= 0.25`. Server data is never mirrored into React state (R4, FR-014) — **C41** · `/senior-fe-engineer`
- [X] T051 [US3] Wire the same `ThresholdSlider` into `app/compare/page.tsx` so the comparison recomputes for the active threshold — **C42** · `/senior-fe-engineer`
- [X] T052 [P] [US3] Gate the owner-list re-order transition behind `prefers-reduced-motion` in `app/globals.css`; one CSS transition is the entire motion budget (FR-036, Story 3 scenario 5) — **C43** · `/ui-ux-pro-max`
- [X] T053 [P] [US3] Write `lib/format.test.ts` — percent precision, and the boundary case that an owner at 24.98% against a 25% threshold resolves on the **unrounded** value so the displayed number never contradicts inclusion (FR-015, SC-003, R13) — **C44** · `/senior-fe-engineer`

**Checkpoint**: the tool is an investigation rather than a static report.

---

## Phase 6: User Story 4 — Review the red flags on a company (Priority: P4)

**Goal**: a short panel naming three specific concerns — sub-threshold chains that total above
the line, ownership that loops back on itself, and dormant shell shareholders.

**Independent Test**: open Harborline at 25% and confirm **Diane Okafor** flagged with a total
of 27.0% and a largest single chain of 9.0%, both consistent with the owner list on the same
page; open the Orion loop company and confirm the cycle is named in order (quickstart V3, V8).

### Implementation for User Story 4

- [X] T054 [US4] Add `Q4_SUB_THRESHOLD_AGGREGATION` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md`: `sum(p) AS total, max(p) AS largestSinglePath`, `WHERE total >= $threshold AND largestSinglePath < $threshold`, `o.id AS personId`, `ORDER BY total DESC, name`, `LIMIT 20` — **C45** · `/senior-fe-engineer`
- [X] T055 [US4] Verify `Q4_SUB_THRESHOLD_AGGREGATION` from `lib/queries.ts` against CognoDB on Harborline: Diane Okafor at `total = 0.27`, `largestSinglePath = 0.09`. `total` must equal the `effective` Q1 reports for her — a disagreement means Q1's 20-chain slice leaked into its arithmetic — **C45** · `/senior-fe-engineer`
- [X] T056 [US4] Add `Q5_CIRCULAR_OWNERSHIP` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md`: `[:OWNS*2..6]` back to the same node, `WITH DISTINCT nodes(path)`, **both `cycle` (names) and `cycleIds` projected from the same list so they stay positionally aligned**, `ORDER BY size(cycle), cycleIds`, `LIMIT 5`. The sort key is the id list because deduplicating on nodes keeps two loops that share a name sequence, and a name-based sort cannot then separate them — that would make the `LIMIT 5` cut nondeterministic (R20). No visited-set — relationship-isomorphism plus the bound is the termination argument (R10). `cycleIds` is what makes FR-023 satisfiable for this flag; a name list is not a link target — **C46** · `/senior-fe-engineer`
- [X] T057 [US4] Verify `Q5_CIRCULAR_OWNERSHIP` from `lib/queries.ts` against CognoDB on the Orion → Vega → Lyra loop: it terminates, names the entities in order, and returns `cycleIds` of the same length as `cycle` with each id belonging to the name at the same position (SC-011, FR-011, FR-021, FR-023). T001's second Step 0 probe already proved the mechanics on throwaway nodes — the list `ORDER BY`, the parallel-edge collapse, the two-same-named-loops case — so what is left here is the seeded assertion only. If T001 was skipped, this task inherits all four checks and the query is unproven until it passes them — **C46** · `/senior-fe-engineer`
- [X] T058 [US4] Add `Q6_DORMANT_SHAREHOLDER` to `lib/queries.ts`, verbatim from `contracts/cypher-queries.md`: one hop only, `s.id AS companyId`, `ORDER BY o.percent DESC, name`, `LIMIT 10`. A dormant entity four levels up is not a shareholder of this company — **C47** · `/senior-fe-engineer`
- [X] T059 [US4] Verify `Q6_DORMANT_SHAREHOLDER` from `lib/queries.ts` against CognoDB: Kestrel Nominees Ltd returns with its jurisdiction and incorporation year — **C47** · `/senior-fe-engineer`
- [X] T060 [US4] Implement `toSubThresholdFlag`, `toCircularFlag` and `toDormantShareholderFlag` in `lib/mappers.ts`, each returning the matching `Flag` union variant with its `kind` discriminator set. `toCircularFlag` carries **both** `cycle` and `cycleIds` through unchanged — it must not zip, trim or re-order them, because Q5 already returns them aligned and a mapper that reshapes a list has started computing (Principle IV) — **C48** · `/senior-fe-engineer`
- [X] T061 [US4] Fill `app/api/companies/[id]/flags/route.ts`: `await params`, parse `threshold`, run Q4, Q5 and Q6, and merge the three into **one flat `Flag[]`** so the panel maps once. Only Q5 ignores `threshold` — a cycle is structural, not proportional (R12) — **C49** · `/senior-fe-engineer`
- [X] T062 [US4] Create `components/FlagPanel.tsx` — one `.map()` and one `switch (flag.kind)`; each flag links to its subject, and the link target is per variant: `personId` for `sub-threshold-aggregation`, `companyId` for `dormant-shareholder`, and **each entity in the loop by its `cycleIds[i]`** for `circular-ownership`, rendering `cycle[i]` as the label. FR-023 is satisfied by the id, never by the display name — two companies can share a name and must not collapse into one link. **This is the only place `--flag` and `TriangleAlert` may appear** anywhere in the app (FR-024, the amber rule) — **C50** · `/ui-ux-pro-max`
- [X] T063 [US4] Mount `FlagPanel` on `app/company/[id]/page.tsx` between the chain breakdowns and the register facts (FR-026), fetching `/api/companies/[id]/flags` with SWR through `lib/swr.ts` and **keyed on the threshold `useState` T049 owns**, with `keepPreviousData: true` — FR-013 requires the flags to recompute with the owner list, and a flags panel reading a hardcoded `0.25` while the slider sits at 10% contradicts the owner list on the same page. Only Q5's cycle is threshold-independent, and that is decided server-side in T061, not here (FR-013, FR-026) — **C51** · `/senior-fe-engineer`
- [X] T064 [US4] Wire all four states on the flags panel in `app/company/[id]/page.tsx`. The flags panel is its own data view with its own request, so `app/error.tsx` (which catches render-time throws, not SWR fetch errors) and `app/company/[id]/loading.tsx` (route-level, resolved before either panel's client fetch settles) cover neither of them: **loading** renders a flag-shaped skeleton inside the panel, never a spinner and never a blank gap where the panel will be; **empty** — `flags.length === 0` — says "no flags found" rather than rendering an empty box, and is the state the clean bidder must produce; **not found** does not apply, the parent 404 already owns it; **503** renders `DatabaseErrorState` scoped to the panel with a working retry, leaving the owner list above it intact. A failed flags fetch must never blank the answer the page exists to give (FR-029, FR-030, SC-008, SC-009, Principle VII, V9) — **C51** · `/senior-fe-engineer`
- [X] T065 [US4] Add the Q4 test to `lib/queries.test.ts` — Harborline subgraph, asserting three paths at `0.09` each, `total = 0.27`, and `largestSinglePath < 0.25` (R13) — **C52** · `/senior-fe-engineer`

**Checkpoint**: the credibility layer is in, and the negative result is demonstrable.

---

## Phase 7: User Story 5 — Read the register facts (Priority: P5)

**Goal**: the plain filing details at the bottom of the company page — jurisdiction,
incorporation year, status, directors with roles, direct shareholders with stated stakes.

**Independent Test**: open any company and confirm all five are present and match the loaded
record; open Cascadia, Summit Ridge and Ridgeline Capital and confirm **Marcus Webb** appears as
a director on each and in none of the owner lists (Story 5 scenario 3).

### Implementation for User Story 5

- [X] T066 [P] [US5] Create `components/CompanyFacts.tsx` rendering the Q8 projection: `jurisdiction` with `jurisdictionName` as "KY — Cayman Islands (offshore)" when `isOffshore`, `incorporated`, `status`, each director with their role, and each shareholder with its stake and whether it is a `Person` or a `Company` (FR-025, R17) — **C53** · `/ui-ux-pro-max`
- [X] T067 [US5] Mount `CompanyFacts` last on `app/company/[id]/page.tsx`, completing the FR-026 order: owners → threshold → chains → flags → facts. It reads the `Company` already fetched in T035; no second request — **C54** · `/senior-fe-engineer`

**Checkpoint**: all five stories are independently functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T068 Disclose every cap in the UI: "showing the first 50" on the owner list, the first 20 on search, the first 10 on compare, the flag panel footnote, and a per-owner note in `components/OwnerList.tsx` when `pathCount > paths.length`. Decided by `rows.length === CAP` (R3, FR-009, V14) — **C55** · `/ui-ux-pro-max`
- [X] T069 State on `app/company/[id]/page.tsx` that traversal stops at six steps, so a reader cannot take the result as exhaustive (FR-009, spec edge cases) — **C56** · `/ui-ux-pro-max`
- [X] T070 Accessibility pass across `app/` and `components/`: keyboard-only completion of search, chips, threshold, owner expansion and compare selection; visible focus at every step; `aria-label` on every icon-only button; accessible text contrast (FR-034, FR-035, SC-012, V12) — **C57** · `/ui-ux-pro-max`
- [X] T071 375px pass across `app/` and `components/` — the chain breakdown in `components/PathBreakdown.tsx` keeps its indentation and digit alignment (FR-034, V12) — **C58** · `/ui-ux-pro-max`
- [X] T072 Audit the repo for the amber rule: `grep` for `--flag` and `TriangleAlert` across `app/` and `components/` and confirm both appear only inside `components/FlagPanel.tsx` (FR-024, V12). In the same pass audit the percent format: `grep` for `toFixed`, `* 100`, `/ 100` and a literal `%` in a template across `app/` and `components/`, and confirm every hit routes through `lib/format.ts`. FR-032 asks for one format and one precision across every view, and five components render percentages — the amber rule got an audit because a rule nothing checks is a rule that drifts, and this one drifts the same way (FR-024, FR-032, V12) — **C59** · `/senior-fe-engineer`
- [X] T073 Verify no error surface in `app/api/` or `components/states/` exposes a stack trace, credential, connection string or raw driver code, and that 503 is the only retried status (FR-030, R9, V9) — **C59** · `/senior-fe-engineer`
- [X] T074 Run the performance check from `quickstart.md` V10 against CognoDB: owner list, comparison and flag set each under 3 s on the seeded dataset, and the slider stays responsive while a request is in flight (SC-007) — **C60** · `/senior-fe-engineer`
- [X] T075 Run `npm run lint && npm run typecheck && npm run build && npm run test` and confirm all four pass **and** that the two query tests report as run, not skipped (quickstart Step 2, R13) — **C61** · `/senior-fe-engineer`
- [X] T076 Run every `quickstart.md` Step 3 scenario V1–V14 against CognoDB and record the results — **C62** · `/senior-fe-engineer` — **Run, with two caveats.** V1–V14 all pass against live CognoDB on a local production build. V5's boundary case is proved by `lib/format.test.ts` rather than by finding a seeded owner at exactly 24.98%, and V4's "flag disappears below 9%" transition was checked at the API level (`Q4` at `threshold=0.05` returns `[]`) as well as on screen.
- [X] T077 Write `README.md`: the use case, the why-a-graph-database argument, a Mermaid data-model diagram, setup instructions, the eight queries explained, screenshots, the synthetic-data provenance note, the CognoDB c0 constraint note, the neo4j-driver 5.x pin rationale, and the relationship-isomorphism termination argument a reviewer will ask about (R10, `draft.md` §13) — **C63** · `/senior-fe-engineer` — **Written, with screenshots.** The use case, the why-a-graph-database argument, the Mermaid data model, setup, the eight queries explained, the synthetic-data note, the c0 constraints, the driver 5.x pin, the termination argument (now node-uniqueness, R25) and a Compatibility section carrying all four CognoDB findings. Six screenshots in `docs/screenshots/`, captured from a local run against live CognoDB: landing, search, the expanded chain arithmetic, the diagram, the flag panel and the compare view. Only the recording remains, and it is listed in the README's own "Still outstanding" section.
- [ ] T078 Re-verify V1, V2 and V6 against the **live hosted Vercel URL** backed by live CognoDB, not localhost (plan Implementation Sequence item 12) — **C64** · `/senior-fe-engineer` — **NOT DONE: no longer blocked.** T004 landed, so `https://ownership-trace.vercel.app/` exists and only needs the pass. V1, V2 and V6 all pass against live CognoDB on a local production build (`next start`).
- [ ] T079 Record the screen recording walking the contract scenario end to end — a mandatory deliverable, not a nicety — **C65** · `/senior-fe-engineer` — **NOT DONE: needs the maintainer.** A screen recording cannot be produced from this environment.

---

## Phase 9: User Story 6 — See the ownership structure as a diagram (Priority: P6)

**Goal**: a supplementary diagram form of the owners panel and the compare view, drawing the
entities and stakes already on screen, laid out by hop distance from the subject company.

**⚠️ This phase is gated, and the gate is the requirement.** `docs/wexa-ai-draft.md` §14 permits
a supplementary graph only once the chain breakdown, the flags panel and the compare view are
finished, and forbids a graph as the primary view. **FR-039 draws the line wider than that**: it
forbids starting the diagram before **FR-001 to FR-026** are satisfied, and FR-025 and FR-026 are
US5. The precondition is therefore **US1 through US5 complete**, not US1, US2 and US4 — which
also means the drop order below is one-way. Drop US3, US4 or US5 and US6 is no longer permitted
to exist; US6 is dropped first anyway, so the two rules never actually conflict. It sits after
Phase 8 because the baseline product is a complete, validated, deployed submission without it,
and because SC-018 requires that deleting it leaves SC-001 to SC-013 and every earlier acceptance
scenario still passing. **If the schedule is tight, this entire phase is the first thing to drop,
and dropping it costs nothing.**

Note that FR-040 forbids the diagram from adding stored data, a query, a request, or any fact the
written views do not already state. Every task below therefore reads data the page has already
fetched. **A task in this phase touching `lib/queries.ts`, `scripts/seed/`, `app/api/`,
`data-model.md` or `contracts/` means the phase has gone wrong.**

**Independent Test**: on Cascadia, switch the owners panel to its diagram form and confirm the
intermediate holding shared by two controlling people is drawn once with two arrows leaving it,
that every entity name and stake label matches the written chain exactly, and that a reader can
point at the junction unaided (spec US6 Independent Test, SC-014, SC-015).

### Implementation for User Story 6

- [X] T080 [US6] Add `@xyflow/react` `^12.11.2` and `@dagrejs/dagre` `^3.1.0` to `package.json` dependencies and install with npm so `package-lock.json` updates; confirm both appear under `dependencies` and that `npm run build` still passes. These are the first runtime dependencies added since the scaffold and each must be defensible in the interview (R24, SCAFFOLD §4 Step 4) — **C66** · `/senior-fe-engineer`
- [X] T081 [US6] Create `lib/graph.ts` exporting `toDiagramModel(owners: BeneficialOwner[], subject: CompanySummary)` → `{ nodes: DiagramNode[]; edges: DiagramEdge[]; omitted: number }`, plus the two types in `lib/types.ts`. It walks each `OwnershipPath`, keys nodes by `PathNode.id` so an entity reached by several chains is emitted **once** (FR-041), emits one edge per `weights[i]` from `nodes[i]` to `nodes[i+1]` carrying the raw 0–1 fraction, assigns `depth` as the hop distance to the subject, and applies the legibility budget by keeping the highest-`effective` owners' chains first and reporting the count it dropped. It reads the already-fetched SWR result and issues no request (FR-040, FR-044, FR-047) — **C66** · `/senior-fe-engineer`
- [X] T082 [P] [US6] Write `lib/graph.test.ts` — the fourth test. Assert on the Cascadia shape that an entity on two chains yields exactly one node and two edges, that `nodes.length === weights.length + 1` holds per chain, that a circular arrangement produces a closed edge set and terminates (FR-048), and that exceeding the budget reports a non-zero `omitted` rather than silently truncating (FR-041, FR-047). Pure function, no database, so no `skipIf` guard — **C66** · `/senior-fe-engineer`
- [X] T083 [US6] Create `lib/graphLayout.ts` wrapping `@dagrejs/dagre`: fixed `rankdir: 'BT'` so owners sit above the company they own, fixed node dimensions, fixed ranker, and **no randomised tie-breaking** — the same model must yield identical coordinates on every call (FR-045, SC-016). Export one `layout(model)` → positioned nodes. Keeping dagre behind this module means `components/` never imports it, so swapping the layout engine is a one-file change — **C67** · `/senior-fe-engineer`
- [X] T084 [US6] Create `components/OwnershipDiagram.tsx` on `@xyflow/react` with custom node types for person and company and a distinct treatment for the subject company (FR-042). Percentages on edges and on person nodes go through `lib/format.ts` — never a local `toFixed` (FR-043, FR-032). **Disable the library defaults that contradict the spec**: `nodesDraggable={false}`, `nodesConnectable={false}`, `panOnDrag={false}`, `zoomOnScroll={false}`, `zoomOnDoubleClick={false}`, `preventScrolling={false}`, no minimap, no controls, `fitView` with a fixed padding. FR-045 and FR-046 forbid nodes moving; a capability that arrives because it shipped switched on is scope that cannot be defended (R24) — **C68** · `/ui-ux-pro-max`
- [X] T085 [US6] Add the written ⇄ diagram toggle to `components/OwnerList.tsx` and mount `OwnershipDiagram` beside the list in `app/company/[id]/page.tsx`. The toggle is pure UI state in `useState`, never SWR, and both forms read the **same** SWR result, so switching issues no request and preserves the active threshold (FR-012, FR-040, SC-016). The written list stays the default form on load (FR-038) — **C69** · `/senior-fe-engineer`
- [X] T086 [US6] Lift the selected-person id into the single `useState` on `app/company/[id]/page.tsx` that both `OwnerList` and `OwnershipDiagram` read, so selecting in either marks the same person in the other (FR-046). Emphasis is a class change only — de-emphasised nodes stay visible and **no node position is recomputed** (FR-046, SC-016). Selecting also surfaces that person's multiplication and total beside the diagram (US6 scenario 5). In the same pass lift T050's newly-visible id set out of `OwnerList` onto the page, still derived from the two SWR results and never mirrored into state, so T089 can mark new branches with the treatment the list already uses (R4, FR-014) — **C69** · `/senior-fe-engineer`
- [X] T087 [US6] Render the legibility-budget disclosure in `components/OwnershipDiagram.tsx` when `omitted > 0`: state that part of the structure is shown, quantify what is left out, and point at the written list as the complete record. Same honesty rule as the caps in T068 — a diagram that truncates silently reads as complete (FR-047, FR-009) — **C70** · `/ui-ux-pro-max`
- [X] T088 [US6] Mount `OwnershipDiagram` on `app/compare/page.tsx` as the diagram form of the comparison: every selected company at the base, a shared controller drawn once with a route to each company it controls, and a company sharing nothing drawn as a disconnected structure rather than dropped. The meeting point already returned by `Q3_MEETING_POINT` is marked distinctly (US6 scenario 6, FR-042) — **C71** · `/senior-fe-engineer`
- [X] T089 [US6] Wire all four states on the diagram in `app/company/[id]/page.tsx` and `app/compare/page.tsx`, reusing `components/states/`: loading is a diagram-shaped placeholder and never a spinner, empty reuses the owner list's empty state and offers a lower threshold, not-found is owned by the parent 404, and 503 renders `DatabaseErrorState` scoped to the panel with a working retry and never a blank canvas. Under a threshold change the previous diagram stays on screen — `keepPreviousData` already governs the fetch both forms read. Newly revealed branches carry the **same** "new at this threshold" treatment `components/OwnerList.tsx` uses, reading the set T086 lifts onto the page — a diagram that survives the threshold change without saying which branches are new leaves two forms of one panel disagreeing about what changed (FR-049, FR-029, FR-014, US6 scenarios 7 and 9) — **C72** · `/ui-ux-pro-max`
- [X] T090 [US6] Accessibility and 375px pass on the diagram. Every node keyboard reachable with visible focus and every selection operable without a pointer; the structure exposed to assistive technology **as text** — a described list of who owns what and at what stake — so a screen-reader user learns the same relationships without the picture; all motion gated behind `prefers-reduced-motion`, including the appearance of branches when the threshold drops; and at 375px the diagram stays readable or falls back to the written form with an explicit note rather than rendering a tangle (FR-049, FR-034, FR-035, FR-036, SC-012, spec diagram edge cases) — **C73** · `/ui-ux-pro-max`
- [X] T091 [US6] Close the phase: re-run the T072 amber and percent-format audits over `components/OwnershipDiagram.tsx` and `lib/graph.ts` — `--flag` and `TriangleAlert` must still appear only in `components/FlagPanel.tsx`, and every percentage must still route through `lib/format.ts`; re-run `npm run lint && npm run typecheck && npm run build && npm run test` with the four tests reporting as run; run **`quickstart.md` V15 to V18** against CognoDB and record the results here — V15 is SC-014 and SC-015 (every name and percentage matches the written view at the same precision, checked at two thresholds), V16 is SC-016 (switching forms issues no request; the same company at the same threshold lays out identically; selection is shared and moves no node), V17 is SC-017 (a reader names the connected pair on the compare view unaided), and **V18 is SC-018 — delete the diagram on a scratch branch and confirm V1–V14 and the build all still pass**; then add the diagram section and screenshot to `README.md` and extend the T079 recording to show it. If the recording is not re-cut, say in the README that the diagram is not in it (FR-024, FR-032, SC-018) — **C74**, **C75** · `/senior-fe-engineer` — **Audits and gates done; media outstanding.** The amber and percent-format audits pass over `components/OwnershipDiagram.tsx` and `lib/graph.ts`; lint, typecheck, build and all four tests are green; V15, V16, V17 verified in the browser and **V18 verified by deleting the diagram in a scratch copy of the tree** — no dangling reference, build/typecheck/lint clean, 15 tests still passing. The diagram screenshot and the re-cut recording are not done, and the README says so.

**Checkpoint**: the structure is visible as a picture, and the product is still complete without it.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 blocks everything. T002 depends on T001. T005 → T006 → T007. T004 is independent of the design chain and should land on day one.
- **Foundational (Phase 2)**: depends on Setup. T014 → T015 → T016 → T017. T017 **blocks every user story** — no query can be verified against a graph that has not been seeded.
- **User Stories (Phase 3–7)**: all depend on Phase 2 completing.
- **Polish (Phase 8)**: depends on the stories it audits.
- **US6 (Phase 9)**: gated behind **US1 to US5** by FR-039 — the requirement names FR-001 to
  FR-026, and FR-025/FR-026 are US5 — and placed after Polish because the
  submission is complete, validated and deployed without it. It is the only phase that can be
  deleted in full without failing a success criterion — SC-018 makes that a test rather than a
  hope.

### User Story Dependencies

- **US1 (P1)**: depends only on Foundational. No dependency on any other story.
- **US2 (P2)**: depends only on Foundational. It reuses `lib/queries.ts` and `lib/mappers.ts` but shares no component with US1, so it is independently demonstrable.
- **US3 (P3)**: depends on **US1** — the threshold governs the owner list US1 builds. T051 additionally touches the compare page, so run it after US2 or skip it and return.
- **US4 (P4)**: depends on Foundational for the queries and on **US1** for the company page it mounts into (T063). Q4's verification cross-checks Q1, so T023 should precede T055. It also has a **soft dependency on US3**: T063 keys the flags fetch on the threshold `useState` T049 creates. Run US3 first and the two panels agree by construction. Skip US3 and T063 keys on the constant `0.25` instead, which is correct — FR-013 cannot be violated by a threshold that never moves — but the drop order (US5, then US4, then US3) means US4 goes first anyway, so this ordering is the one that actually happens.
- **US5 (P5)**: depends on **US1** — it renders the `Company` T035 already fetched.
- **US6 (P6)**: depends on **US1** for the owners panel it becomes a second form of and on **US2** for the compare view it also draws. FR-039 additionally makes **US3, US4 and US5** preconditions — not technically, but because FR-001 to FR-026 must all be satisfied before the diagram is started, and that range covers the threshold, the flags and the register facts. Since US6 is the first thing dropped, the gate and the drop order never collide; keeping US6 after cutting any of US3–US5 would. It adds no query and no endpoint, so it depends on nothing in Phase 2 beyond the types.

### Within Each User Story

- Query → CognoDB verification → mapper → route handler → component → page → states.
- **Every query is verified against CognoDB before the next one is written** (Principle V, R15). This is the ordering rule that costs the most and saves the most.
- `lib/queries.ts` and `lib/mappers.ts` are single files: their tasks are strictly sequential.

### Parallel Opportunities

- Setup: T003, T008, T009 are `[P]`. T004 runs alongside the whole design chain.
- Foundational: T011, T012, T013, T018, T019 are all `[P]` — five different files.
- US1: T027–T029 (three route files) are `[P]`; T030, T031, T032, T036 (four components) are `[P]`.
- US2: T045 is `[P]` against the query work.
- US3: T048, T052, T053 are `[P]`.
- US5: T066 is `[P]` against anything in US4.
- US6: T082 is `[P]` — a pure-function test in its own file, writable as soon as T081 lands. T084 is `[P]` against T083 in principle, but `OwnershipDiagram` consumes `layout()`, so building it first means building against an unwritten signature.
- Across stories: once Phase 2 is done, US1 and US2 can run on separate developers. US3, US4 and US5 all land on `app/company/[id]/page.tsx`, so they serialise at the mount step even when their components are built in parallel.

---

## Parallel Example: User Story 1

```bash
# Three route handlers, three files, no shared state:
Task: "Fill app/api/companies/route.ts"
Task: "Fill app/api/companies/[id]/route.ts"
Task: "Fill app/api/companies/[id]/owners/route.ts"

# Four presentation components, four files:
Task: "Create components/SearchInput.tsx"
Task: "Create components/ExampleChips.tsx"
Task: "Create components/PathBreakdown.tsx"
Task: "Create app/company/[id]/loading.tsx"
```

Note what is **not** in either list: T020, T022 and T024 all write to `lib/queries.ts`, and
T026 writes three mappers into `lib/mappers.ts`. Principle I's payoff — a reviewer opens one
file — is paid for in exactly this serialisation.

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup — T001 first, and T004 the same day.
2. Phase 2 Foundational — nothing starts until T017 seeds CognoDB and proves idempotency.
3. Phase 3 US1.
4. **STOP and VALIDATE**: quickstart V1, V2, V11 against CognoDB.
5. Deploy. This alone answers the question the tool exists to answer.

### Incremental Delivery

Setup + Foundational → US1 (MVP, deploy) → US2 (deploy) → US3 → US4 → US5 → Polish → US6.
Each story adds a distinct finding without breaking the one before it.

### If the schedule slips

Drop order: **US6 first, then US5, then US4, then US3.** US6 leads the list because
`draft.md` §14 already treats it as conditional ("if… all finished and time remains") and
SC-018 proves nothing else depends on it. It is also the only order FR-039 allows: that
requirement gates the diagram on FR-001 to FR-026, so cutting US5, US4 or US3 while keeping US6
ships a build that violates it. The remaining order is `plan.md`'s. US1, US2, the
hosted deploy, the README and the recording are never dropped — they are either the product
itself or explicitly mandatory deliverables.

Dropping US6 costs the two new dependencies too: leave them out of `package.json` rather than
shipping a build that installs a diagram library it never imports.

Dropping US4 also drops T065 (the Q4 test) and the flag half of quickstart V3. **Say so in the
README** rather than leaving `research.md` R13 and `quickstart.md` claiming coverage that was
cut.

---

## Notes

- `[P]` = different file, no dependency on an incomplete task.
- Copy Cypher from `contracts/cypher-queries.md`. `docs/wexa-ai-draft.md` §8 is wrong in five
  places and all five pass on a hand-made subgraph while failing on the seeded one.
- A `{low, high}` object anywhere in `lib/mappers.ts` means `disableLosslessIntegers: true` was
  lost from `lib/neo4j.ts`.
- A `0.25` reaching a component as `25` is a bug. Conversion happens once, in `lib/format.ts`.
- A `.filter()` appearing in `lib/mappers.ts` is a defect with no precedent to point at — R19
  deliberately removed the one exception that existed.
- Commit after each task or logical group. `AGENTS.md`'s `nextjs-agent-rules` block is rewritten
  by `next dev`; commit it alongside the work rather than deleting it.
- The diagram adds no query, no endpoint, no stored data and no request (FR-040). A US6 task
  reaching into `lib/queries.ts`, `app/api/`, `scripts/seed/`, `data-model.md` or `contracts/`
  is the signal the phase has drifted out of its boundary.
- Node-diagram libraries ship dragging, panning, zooming and free positioning switched **on**.
  FR-045 and FR-046 forbid all of it. T084 disables them explicitly; inheriting a default is not
  a decision that survives being asked about.
