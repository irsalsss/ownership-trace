# Commit Plan — Beneficial Ownership Explorer

**Feature**: `001-beneficial-ownership-explorer`
**Source**: `tasks.md` (T001–T091), sliced per research **R21**; ownership per **R23**.

75 commits. Each one carries a conventional-commit subject, the tasks it closes, one owning
agent, and the gate that must be green before it lands. C66–C75 are the gated US6 diagram phase
and are the first thing dropped if the schedule tightens.

**The slicing test**: can a reviewer read this diff without opening another file? That is why
each query ships with its own CognoDB verification instead of eight queries arriving together.

---

## Standing rules

1. **Every commit leaves the tree green.** `npm run lint && npm run typecheck && npm run build`
   passes before it lands. A commit that only compiles because the next one exists is not a
   commit.
2. **No commit spans two user stories.** The drop order in `plan.md` (US5, then US4, then US3)
   has to be executable by not writing commits, not by unpicking a merge.
3. **A query is committed only after it passed against CognoDB.** The verification task folds
   into the commit that introduces the query, and the result goes in the commit body as
   evidence (R21, Principle V).
4. **Commit messages are English.** So are code, comments, and anything written into the repo.
5. **Nothing is committed until Irsal says so.** This document plans the history; it does not
   authorise writing it.

---

## Standing brief — `/ui-ux-pro-max`

Inherited by all 23 UI commits. Stated once here so it is not restated 23 times.

> Build to the visual standard of a current AI-company product surface. Generous spacing, a
> restrained type scale with real hierarchy, deliberate use of weight and colour rather than
> borders everywhere, and none of the default-shadcn flatness that makes a take-home look like
> every other take-home. The signature element is `PathBreakdown` — a ledger tape a
> non-technical reader can follow — so the whole surface should be calm enough that the
> arithmetic is the loudest thing on the page.
>
> Primitives go in `components/ui/` at shadcn's default, feature components in `components/`,
> state components in `components/states/` (R22).

Three constraints the brief does **not** get to reinterpret:

| Constraint | Rule |
|---|---|
| **The amber rule** | `--flag` and `TriangleAlert` appear on red flags and nowhere else — not on hover, not on a neutral badge, not on a CTA (FR-024). Amber spent anywhere else and the flag panel stops meaning anything. |
| **No dark mode** | shadcn writes a `.dark` block. Leave it, never toggle it. The palette is designed for light. |
| **Denied dependencies** | No second component library, no second icon set, no Framer Motion, no state library. One CSS transition is the whole motion budget, gated behind `prefers-reduced-motion`. |

## Standing brief — `/senior-fe-engineer`

Inherited by all 52 integration commits.

> Cypher comes **verbatim from `contracts/cypher-queries.md`**, never from
> `docs/wexa-ai-draft.md` §8, which is wrong in five places. All of it lives in `lib/queries.ts`.
> Route handlers read params → `read()` → map → return, and past ~20 lines logic has leaked out
> of `lib/`. `lib/mappers.ts` is the only module that sees a driver record, and it must not
> filter, sort, or compute. The query cache owns fetched data and is reached only through the
> per-endpoint hooks in `api/`; React `useState` owns UI state; there is no global store. Shares
> are 0–1 fractions until `lib/format.ts` renders them.

---

## Phase 1 — Setup

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C01** | `chore(db): verify CognoDB path arithmetic, list ordering and PING through read()` | T001, T002 | `senior-fe-engineer` | `product = 0.2` on CognoDB; the Q5 probe returns two rows in a stable `cycleIds` order with `leftover = 0`; `[{ ok: 1 }]` with no `{low, high}`. **Blocking — nothing else starts** |
| **C02** | `test(config): load .env.local into Vitest via loadEnv` | T003 | `senior-fe-engineer` | `COGNODB_URI` visible to `vitest run`; skipped tests log why |
| **C03** | `chore(deploy): connect Vercel and deploy the empty shell` | T004 | `senior-fe-engineer` | Hosted URL serves the scaffold page with all three env vars set |
| **C04** | `chore(ui): shadcn init with the Neutral base colour` | T005 | `ui-ux-pro-max` | `components.json` written with shadcn's default `aliases.ui`; `lib/utils.ts` has `cn()` |
| **C05** | `feat(ui): add the ten shadcn primitives` | T006 | `ui-ux-pro-max` | Ten files under `components/ui/` |
| **C06** | `feat(ui): apply the SCAFFOLD palette and drop the dark-mode block` | T007 | `ui-ux-pro-max` | shadcn's `:root` overridden; `--flag` trio defined; create-next-app's `prefers-color-scheme: dark` gone |
| **C07** | `feat(ui): IBM Plex via next/font and the synthetic-data footer` | T008 | `ui-ux-pro-max` | Geist wiring gone; footer states the data is synthetic (FR-033) |
| **C08** | `feat(ui): the twelve-icon vocabulary in lib/icons.ts` | T009 | `ui-ux-pro-max` | One icon set; `TriangleAlert` exported as flag-reserved |

C04 → C05 → C06 is strictly ordered: `init` rewrites `globals.css`, so the palette lands after
it or gets written twice (R14). C03 runs alongside the whole design chain and should land on
day one.

---

## Phase 2 — Foundational

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C09** | `refactor(types): reconcile lib/types.ts against the real projections` | T010 | `senior-fe-engineer` | `PathHop`, the two invented flag kinds, the thin `Company` and `ComparisonResult.companies` are **deleted**, not left beside their replacements |
| **C10** | `feat(lib): BIDDERS as the single source for the four bidders` | T011 | `senior-fe-engineer` | Four entries with editorial hooks (R18) |
| **C11** | `feat(lib): id to search-fragment helper for the not-found state` | T012 | `senior-fe-engineer` | Returns null below two characters (R7) |
| **C12** | `feat(lib): SWR fetcher with 503-only bounded retry` | T013 | `senior-fe-engineer` | 2 s / 4 s / 8 s, three attempts; 400 and 404 never retry (R9) |
| **C13** | `feat(seed): constraints and the TEXT index on nameLower` | T014 | `senior-fe-engineer` | `TEXT`, not range — a range index cannot serve `CONTAINS` (R16) |
| **C14** | `feat(seed): the core scenario nodes` | T015 | `senior-fe-engineer` | All nine FR-028 patterns; imports `BIDDERS`; reads like prose |
| **C15** | `feat(seed): deterministic background generator` | T016 | `senior-fe-engineer` | Seeded LCG, no `Math.random()` (R11) |
| **C16** | `chore(seed): batch the teardown and seed CognoDB` | T017 | `senior-fe-engineer` | Counts unchanged on re-seed (SC-010); `unsafe = 0`; teardown via `CALL … IN TRANSACTIONS` on an autocommit session |
| **C17** | `feat(ui): the four data-view state components` | T018 | `ui-ux-pro-max` | Loading is a result-shaped skeleton, not a spinner; no diagnostics anywhere (FR-030) |
| **C18** | `feat(app): segment error boundary` | T019 | `ui-ux-pro-max` | `app/error.tsx` renders the database-unreachable state |

**C16 blocks every user story.** No query is verifiable against a graph that has not been seeded.

---

## Phase 3 — US1: Find who really controls a company (P1) 🎯 MVP

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C19** | `feat(queries): Q7 company search over an indexed nameLower` | T020, T021 | `senior-fe-engineer` | Verified on the **full 3,000-company dataset**: bidders first, `EXPLAIN` shows the TEXT index not `NodeByLabelScan` (R16) |
| **C20** | `feat(queries): Q1 beneficial owners with path arithmetic` | T022, T023 | `senior-fe-engineer` | Cascadia → Robert Chen `0.399`, `pathCount = 2`, paths `0.264` / `0.135`; `effective` summed over every path, not the slice |
| **C21** | `feat(queries): Q8 company detail without a cartesian product` | T024, T025 | `senior-fe-engineer` | Verified on a company with several directors **and** several shareholders: exactly one row (R19) |
| **C22** | `feat(lib): mappers for search, owners and company detail` | T026 | `senior-fe-engineer` | Pure shape assertions — no `.filter()`, no sort, no arithmetic |
| **C23** | `feat(api): company search endpoint` | T027 | `senior-fe-engineer` | Under two characters returns `[]` without touching the database |
| **C24** | `feat(api): company detail endpoint` | T028 | `senior-fe-engineer` | `await params`; 404 when no row |
| **C25** | `feat(api): beneficial owners endpoint` | T029 | `senior-fe-engineer` | Threshold validated in `[0, 1]`; empty array is a result, never a 404 |
| **C26** | `feat(ui): SearchInput and ExampleChips` | T030, T031 | `ui-ux-pro-max` | 250 ms debounce, two-character floor, four labelled chips (FR-002) |
| **C27** | `feat(ui): PathBreakdown ledger tape` | T032 | `ui-ux-pro-max` | **The signature element.** Indentation and digit alignment survive 375px; `User` / `Building2` driven by `PathNode.kind` |
| **C28** | `feat(ui): OwnerList ranked by effective ownership` | T033 | `ui-ux-pro-max` | "Reached by N chains" reads `pathCount`, **never** `paths.length` |
| **C29** | `feat(app): landing page` | T034 | `senior-fe-engineer` | Scenario named in one line; chips and results both open `/company/[id]` |
| **C30** | `feat(app): company detail page with a result-shaped skeleton` | T035, T036 | `senior-fe-engineer` | Owners panel above every other panel (FR-026) |
| **C31** | `feat(app): four states across search and the owner list` | T037 | `senior-fe-engineer` | Not-found calls Q7 for nearest matches (R7); empty offers a lower threshold |
| **C32** | `test(queries): Q1 against the Cascadia subgraph` | T038 | `senior-fe-engineer` | Reports as **run**, not skipped (R13) |

**Checkpoint after C32**: shippable MVP. Validate quickstart V1, V2, V11 against CognoDB, then deploy.

---

## Phase 4 — US2: Compare the bidders (P2)

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C33** | `feat(queries): Q2 shared owners across the selected companies` | T039, T040 | `senior-fe-engineer` | Robert Chen returns two holdings at `0.399` and `0.2912` |
| **C34** | `feat(queries): Q3 meeting point` | T041, T042 | `senior-fe-engineer` | Row zero is Meridian Asset Group, `reach = 2`, **stable across repeated runs** (R20) |
| **C35** | `feat(lib): toSharedOwner mapper` | T043 | `senior-fe-engineer` | `meetingPoint` is merged by the route, not the mapper |
| **C36** | `feat(api): compare endpoint with deduplicated companyIds` | T044 | `senior-fe-engineer` | Dedupe **before** the 2–4 check; key is `companyIds` not `ids`; max is 4 not 5; no `companies` echo (R5, R18) |
| **C37** | `feat(ui): CompanyPicker` | T045 | `ui-ux-pro-max` | Bidders pre-selected; below two it explains rather than errors |
| **C38** | `feat(app): compare page with all four states` | T046, T047 | `senior-fe-engineer` | `sharedOwners: []` renders as a definite finding, not a blank screen (FR-019) |

---

## Phase 5 — US3: Move the disclosure threshold (P3)

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C39** | `feat(ui): ThresholdSlider` | T048 | `ui-ux-pro-max` | 5%–50%, default 25%, value in `useState` — never a URL param, never SWR (R8) |
| **C40** | `feat(app): recompute owners on threshold change` | T049 | `senior-fe-engineer` | `keepPreviousData: true` — the list never flashes empty mid-drag |
| **C41** | `feat(app): mark owners newly visible at the active threshold` | T050 | `senior-fe-engineer` | Set difference against the `0.25` baseline fetch; no server data mirrored into React state (R4) |
| **C42** | `feat(app): threshold on the compare view` | T051 | `senior-fe-engineer` | Comparison recomputes for the active value |
| **C43** | `feat(ui): gate the owner-list transition behind prefers-reduced-motion` | T052 | `ui-ux-pro-max` | No animation when reduced motion is set (FR-036) |
| **C44** | `test(format): threshold boundary resolves on the unrounded value` | T053 | `senior-fe-engineer` | 24.98% against a 25% threshold (FR-015, SC-003) |

C41 is owned by `senior-fe-engineer` despite rendering as a badge: the set difference is the
hard-to-reverse half (R23).

---

## Phase 6 — US4: Red flags (P4)

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C45** | `feat(queries): Q4 sub-threshold aggregation flag` | T054, T055 | `senior-fe-engineer` | Diane Okafor `total = 0.27`, `largestSinglePath = 0.09`; `total` **equals** Q1's `effective` for her |
| **C46** | `feat(queries): Q5 circular ownership flag` | T056, T057 | `senior-fe-engineer` | Orion → Vega → Lyra terminates and names the loop in order (SC-011) |
| **C47** | `feat(queries): Q6 dormant shareholder flag` | T058, T059 | `senior-fe-engineer` | Kestrel Nominees with jurisdiction and incorporation year; one hop only |
| **C48** | `feat(lib): the three flag mappers` | T060 | `senior-fe-engineer` | Each returns its `Flag` union variant with `kind` set |
| **C49** | `feat(api): flags endpoint merging Q4, Q5 and Q6` | T061 | `senior-fe-engineer` | One flat `Flag[]`; only Q5 ignores `threshold` |
| **C50** | `feat(ui): FlagPanel` | T062 | `ui-ux-pro-max` | **The only file where `--flag` and `TriangleAlert` may appear** (FR-024). One `.map()`, one `switch` |
| **C51** | `feat(app): mount FlagPanel on the threshold with all four states` | T063, T064 | `senior-fe-engineer` | Flags fetch keyed on the same threshold `useState` as the owner list (FR-013); `flags.length === 0` says "no flags found", not an empty box (SC-006); a 503 on the flags fetch leaves the owner list above it intact |
| **C52** | `test(queries): Q4 against the Harborline subgraph` | T065 | `senior-fe-engineer` | Three paths at `0.09`, total `0.27`, largest `< 0.25` |

---

## Phase 7 — US5: Register facts (P5)

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C53** | `feat(ui): CompanyFacts` | T066 | `ui-ux-pro-max` | Renders "KY — Cayman Islands (offshore)", not a bare code (R17) |
| **C54** | `feat(app): mount CompanyFacts last on the company page` | T067 | `senior-fe-engineer` | Completes the FR-026 order; reads the already-fetched `Company`, no second request |

---

## Phase 8 — Polish

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C55** | `feat(ui): disclose every result cap` | T068 | `ui-ux-pro-max` | "Showing the first 50" style copy on all four capped views; per-owner note when `pathCount > paths.length` |
| **C56** | `feat(ui): disclose the six-step traversal bound` | T069 | `ui-ux-pro-max` | A reader cannot take the result as exhaustive (FR-009) |
| **C57** | `fix(a11y): keyboard reachability, visible focus, icon labels` | T070 | `ui-ux-pro-max` | Every view completes start to finish on the keyboard (SC-012) |
| **C58** | `fix(ui): 375px pass` | T071 | `ui-ux-pro-max` | `PathBreakdown` keeps indentation and digit alignment |
| **C59** | `chore(audit): amber rule, percent-format and error-surface audit` | T072, T073 | `senior-fe-engineer` | `--flag` / `TriangleAlert` grep clean outside `FlagPanel`; no percent arithmetic or formatting outside `lib/format.ts` (FR-032); no diagnostics on any error surface |
| **C60** | `chore(perf): verify the three-second budget on CognoDB` | T074 | `senior-fe-engineer` | Owners, comparison and flags each under 3 s (SC-007) |
| **C61** | `chore(gates): lint, typecheck, build and test green` | T075 | `senior-fe-engineer` | Both query tests report as **run**, not skipped |
| **C62** | `chore(validate): run quickstart V1 to V14 against CognoDB` | T076 | `senior-fe-engineer` | All scenarios recorded with results |
| **C63** | `docs(readme): use case, data-model argument, queries, screenshots` | T077 | `senior-fe-engineer` | `draft.md` §13 checklist complete, incl. the relationship-isomorphism termination argument (R10) |
| **C64** | `chore(verify): re-verify V1, V2 and V6 on the hosted URL` | T078 | `senior-fe-engineer` | Against live CognoDB, not localhost |
| **C65** | `chore(deliver): screen recording` | T079 | `senior-fe-engineer` | Mandatory deliverable |

---

## Phase 9 — US6: Ownership diagram (P6)

**Gated.** `draft.md` §14 permits a supplementary graph only once the chain breakdown, the flags
panel and the compare view are finished, and forbids a graph as the primary view. **FR-039 gates
it wider still** — on FR-001 to FR-026, which means US1 through US5, register facts included. So
these ten commits land only after the submission is already complete, validated and deployed, and
cutting C39–C54 while keeping C66–C75 is not a shortcut but a violation. **They are the first
thing dropped**, and SC-018 proves that costs nothing.

None of them may touch `lib/queries.ts`, `app/api/`, `scripts/seed/`, `data-model.md` or
`contracts/`. FR-040 makes the diagram additive-only: no stored data, no query, no request, no
fact the written views do not already state. A diff in this phase reaching one of those paths is
the signal the boundary broke.

| # | Subject | Tasks | Owner | Gate |
|---|---|---|---|---|
| **C66** | `feat(graph): diagram model derived from the fetched chains` | T080, T081, T082 | `senior-fe-engineer` | An entity on two chains yields **one** node and two edges; a circular arrangement terminates; exceeding the budget reports `omitted > 0` rather than truncating silently. `npm run test` reports four tests run |
| **C67** | `feat(graph): deterministic layered layout` | T083 | `senior-fe-engineer` | Same model in, identical coordinates out, on repeated calls (FR-045, SC-016). `dagre` is imported by this file and nothing else |
| **C68** | `feat(ui): OwnershipDiagram` | T084 | `ui-ux-pro-max` | Library defaults for drag, pan, zoom, minimap and free positioning are **explicitly off**; every percentage routes through `lib/format.ts` |
| **C69** | `feat(app): written ⇄ diagram toggle and shared selection` | T085, T086 | `senior-fe-engineer` | Switching forms issues **no request** and preserves the threshold and the selected person (SC-016); selecting in either form marks the same person in the other and moves no node |
| **C70** | `feat(ui): disclose the legibility budget` | T087 | `ui-ux-pro-max` | When `omitted > 0` the diagram says so and quantifies it, and points at the written list as the complete record |
| **C71** | `feat(app): compare view diagram` | T088 | `senior-fe-engineer` | Shared controller drawn once with a route to each company; a company sharing nothing is drawn disconnected, not dropped |
| **C72** | `feat(ui): four states on the diagram` | T089 | `ui-ux-pro-max` | Diagram-shaped skeleton, never a spinner; 503 scoped to the panel leaves the owner list intact; a threshold change never blanks the canvas and marks new branches with the list's own treatment (FR-014) |
| **C73** | `fix(a11y): diagram keyboard, text alternative, reduced motion, 375px` | T090 | `ui-ux-pro-max` | A screen-reader user learns the same relationships **without the picture**; every node keyboard reachable with visible focus |
| **C74** | `chore(audit): re-run the amber, percent and gate checks over the diagram` | T091 | `senior-fe-engineer` | Greps still clean; four tests run; `quickstart.md` **V15 to V18** run against CognoDB and recorded — V15 is SC-014/SC-015, V16 is SC-016, V17 is SC-017, and **V18 is SC-018, verified by deleting the diagram on a scratch branch and confirming V1–V14 and the build still pass** |
| **C75** | `docs(readme): diagram section, screenshot, recording` | T091 | `senior-fe-engineer` | README carries the diagram; the recording shows it, or the README says it does not |

---

## Phase 10 — after v1.0.0

C01–C75 delivered v1.0.0 and are a closed record: the subjects above are the subjects that were
committed, and none of them is rewritten when a later decision reverses them. What follows is
everything that landed after that tag.

| # | Subject | Owner | Gate |
|---|---|---|---|
| **C76** | `refactor(client): extract the search debounce into hooks/useDebounce` | `senior-fe-engineer` | No custom hook is defined inside a component file anywhere in the repo |
| **C77** | `refactor(client): replace SWR with TanStack Query behind api/ hooks` | `senior-fe-engineer` | Retry policy provably unchanged — 503 only, 2 s / 4 s / 8 s, three attempts, 400 and 404 immediate. No component calls `useQuery` or names a URL. `QueryClient` constructed per client, never at module scope. Four gates green |

**C77 reverses a locked decision** (SCAFFOLD §1, "React state + SWR"), on the maintainer's
explicit call after the trade was put to them. The honest accounting is in `CLAUDE.md` under
Stack: SWR was sufficient for the seven read queries this app issues, and the swap bought a
uniform per-endpoint hook layer rather than a missing capability. Recorded here so the reversal is
visible rather than inferred from a diff.

---

## Ownership summary

| Agent | Commits | Where |
|---|---|---|
| `/ui-ux-pro-max` | 23 | C04–C08, C17, C18, C26–C28, C37, C39, C43, C50, C53, C55–C58, C68, C70, C72, C73 |
| `/senior-fe-engineer` | 52 | everything else |

The line is **who owns the file**, not who has an opinion about it. Markup, tokens, copy and
states belong to `ui-ux-pro-max`; the `api/` hook feeding a component, the mapper behind it and the
query behind that belong to `senior-fe-engineer` (R23).

---

## Critical path and slack

**Serial spine** — nothing routes around it:

```
C01 → C16 → C19 → C20 → C22 → C25 → C30 → C32
```

C01 gates everything (CognoDB unproven), C16 gates every query (nothing seeded), and inside US1
the query → mapper → route → page chain cannot be reordered.

**Runs alongside it**: the entire design chain C04–C08, plus C03. `ui-ux-pro-max` can complete
its Phase 1 and Phase 2 work while `senior-fe-engineer` is still seeding, and C17/C18/C26/C27
have no dependency on any query landing.

**Serialisation that cannot be removed**: C19, C20, C21, C33, C34, C45, C46, C47 all write to
`lib/queries.ts`, and C22, C35, C48 all write to `lib/mappers.ts`. Principle I's payoff — a
reviewer opens one file — is paid for here, deliberately.

**Convergence point**: C30, C51 and C54 all mount into `app/company/[id]/page.tsx`, so US3, US4
and US5 serialise at the mount step even when their components were built in parallel.

## If the schedule slips

Drop whole commits, from the bottom:

1. **C66–C75** (US6) — ten commits, and the cheapest cut in the plan. `draft.md` §14 already
   treats the diagram as conditional and SC-018 proves nothing depends on it. It is also the only
   cut that can come first: FR-039 gates the diagram on FR-001 to FR-026, so any of the cuts
   below it forces this one too. Drop the two dependencies with it rather than shipping a build
   that installs a diagram library it never imports.
2. **C53, C54** (US5) — two commits, no dependents.
3. **C45–C52** (US4) — eight commits. This also drops the Q4 test and half of quickstart V3;
   **say so in C63's README** rather than leaving `research.md` R13 and `quickstart.md` claiming
   coverage that was cut.
4. **C39–C44** (US3) — six commits.

**Never dropped**: C01, C03, C16, C19–C32 (US1), C33–C38 (US2), C61–C65. They are the product
itself or explicitly mandatory deliverables.
