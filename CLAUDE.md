@AGENTS.md

# Ownership Trace — engineering contract

Beneficial-ownership tracing over a graph database. Enter a company, see who
ultimately owns it through layered corporate structures, at an adjustable
ownership threshold, with the multiplication chain shown rather than hidden.

Two documents govern this repo. Read both before making a decision they cover:

| Document | Answers |
|---|---|
| `docs/wexa-ai-draft.md` | **What** to build. Data model (§5), the eight Cypher queries (§8), every screen (§10), scope boundaries (§14). |
| `docs/wexa-ai-SCAFFOLD.md` | **How** the repo stands up. Locked decisions (§1), versions (§2), dependency allow/deny list (§4), folder rationale (§5), design tokens (§7), Next 16 corrections (§8), local dev loop (§9), definition of done (§11). |

When this file and those disagree, **those two win** and this file is stale —
fix it.

---

## Stack

Resolved at scaffold time. Do not bump without a reason you can state.

| Thing | Version | Note |
|---|---|---|
| Node | 24.x (22 LTS minimum) | `--env-file-if-exists` is used by the seed script |
| Next.js | 16.3.0 | App Router. **Turbopack is the default bundler for dev *and* build** |
| React | 19.2.8 | ships with Next 16 |
| TypeScript | ^5 | `strict: true` |
| Tailwind CSS | ^4 | Oxide engine, **CSS-first config — there is no `tailwind.config.js`** |
| neo4j-driver | ^5.28.3 | **pinned to 5.x on purpose** — see below |
| SWR | ^2.5.0 | the only data-fetching layer on the client |
| @xyflow/react | ^12.11.2 | **not installed yet** — ownership diagram, User Story 6 only. See below |
| @dagrejs/dagre | ^3.1.0 | **not installed yet** — deterministic layered layout for that diagram |
| tsx | ^4.23.5 | dev — runs `scripts/seed.ts` with no build step |
| Vitest | ^4.1.10 | dev — Node environment only |
| Package manager | npm | lockfile is `package-lock.json` |

**Why neo4j-driver 5.x and not 6.x.** CognoDB documents Bolt 5.0–5.4. The 6.x
driver line adds Bolt 6.0 and, per the driver project's own policy, is allowed
to break API across a major. 6.x would probably negotiate down cleanly, but
"probably" against a managed database with thin public troubleshooting material
is not worth it here. If you verify 6.x works against CognoDB, record it in the
README as a compatibility finding — do not silently bump the pin.

**Why the two diagram packages are listed but not installed.** The supplementary
ownership diagram is spec User Story 6, priority P6, and FR-039 gates it behind
the path breakdown, the flags panel and the compare view all being finished —
`docs/wexa-ai-draft.md` §14 permits a small supplementary graph at that point and
never before. Installing early puts two runtime dependencies into a build that
does not reference them. They go in with the first Story 6 commit, per SCAFFOLD
§4 Step 4.

Both ship dragging, panning, zooming and freely positioned nodes switched on.
FR-045 requires a deterministic arrangement and FR-046 requires that no node
moves on selection, so those defaults are disabled explicitly, not inherited.
Reasoning in full: `specs/001-beneficial-ownership-explorer/research.md` R24.

---

## Commands

```bash
npm run dev          # next dev (Turbopack)
npm run build        # next build (Turbopack)
npm run start        # serve the production build
npm run lint         # eslint
npm run typecheck    # tsc --noEmit
npm run test         # vitest run
npm run test:watch   # vitest
npm run seed         # tsx --env-file-if-exists=.env.local scripts/seed.ts
npm run seed:reset   # same, tears the graph down first
```

`--env-file-if-exists` rather than `--env-file`: Next loads `.env.local` for the
app automatically but a standalone `tsx` process does not, and a hard
`--env-file` turns a missing file into `node: .env.local: not found` instead of
the actionable message `lib/neo4j.ts` throws.

---

## Environment

```bash
COGNODB_URI=bolt+s://<instance-id>.databases.cognodb.com
COGNODB_USER=cognodb
COGNODB_PASSWORD=
```

**The host ends in `.com`, not `.cloud` — the brief is wrong here.**
`docs/wexa-ai.pdf` §3 states the URI form as
`bolt+s://<instance-id>.databases.cognodb.cloud`, and `docs/wexa-ai-draft.md` §5 transcribes
that faithfully. It does not match the instance CognoDB actually provisions. Verified
2026-08-05 against the live instance:

| Host | DNS | Bolt |
|---|---|---|
| `cognodb.cloud` (apex) | NXDOMAIN | — |
| `databases.cognodb.cloud` | NXDOMAIN | — |
| `<instance-id>.databases.cognodb.cloud` | NXDOMAIN | — |
| `<instance-id>.databases.cognodb.com` | resolves | handshake OK, protocol **5.4** |

The `cognodb.cloud` zone does not exist at all, so `.cloud` cannot ever have worked. Use the
URI the console hands you verbatim and do not "correct" it toward the brief. Getting this
wrong fails the first connection attempt with a DNS error, not an auth error, which is why
it reads nothing like a credentials problem.

- `.env.example` is committed. `.gitignore` carries `.env*` with a
  `!.env.example` negation.
- `.env.local` is **never** committed. No password reaches git history.
- Vercel needs all three set in project settings before the first deploy.

### Local dev loop

CognoDB's free tier is small and can pause when idle. Build against a local
container, verify against CognoDB:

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

**The trap:** local Neo4j supports things CognoDB may not. Two days of local
work followed by a first CognoDB run at hour 44 is how this assignment gets
failed. Guard rails, from SCAFFOLD §9:

1. Run the `draft.md` §5 verification query against **CognoDB** first, before
   anything else.
2. After each of the eight queries is written, run it once against CognoDB
   before moving to the next.
3. Seed CognoDB and click through the whole app by the end of day one.

---

## Structure

```
app/
  layout.tsx                  fonts, <html>, global shell
  page.tsx                    landing: search + example chips
  globals.css                 Tailwind import + @theme tokens
  company/[id]/page.tsx       company detail
  compare/page.tsx            compare bidders
  api/
    companies/route.ts               GET  ?q=          → Q7
    companies/[id]/route.ts          GET               → Q8
    companies/[id]/owners/route.ts   GET  ?threshold=  → Q1
    companies/[id]/flags/route.ts    GET  ?threshold=  → Q4+Q5+Q6
    compare/route.ts                 POST              → Q2+Q3

components/                   feature components (empty — see hand-off)
components/ui/                shadcn primitives (empty — see hand-off)
components/states/            loading / empty / not-found / error states

lib/
  neo4j.ts                    driver singleton + read() helper
  queries.ts                  EVERY Cypher string, exported consts
  types.ts                    domain types, hand-written
  mappers.ts                  driver record → domain type
  format.ts                   percent formatting, one place
  errors.ts                   driver error → HTTP status

scripts/
  seed.ts                     entry point, --reset flag
  seed/core.ts                the ~60 hand-written scenario nodes
  seed/background.ts          generator for ~3,000 filler companies
  seed/constraints.ts         constraint + index DDL

docs/                         the two governing documents
```

Import alias is `@/*` → repo root (`tsconfig.json` `paths`). Every import in
`draft.md` assumes it. There is no `src/` directory.

### Rules this structure encodes

**All Cypher lives in `lib/queries.ts`.** Not in route handlers, not in
components, not in the seed scripts' query paths. When a reviewer asks to see
the queries, you open one file. This is the single highest-value structural
decision in the repo — do not erode it "just this once".

**Route handlers stay thin.** Read params → call `read()` → map → return. Past
roughly 20 lines, logic has leaked out of `lib/` and belongs back there.

**`lib/mappers.ts` is the only module that touches a driver record.** Nothing
outside `lib/` should ever see a Neo4j record shape. Types cross that boundary,
records do not.

**`scripts/seed/core.ts` is the story; `background.ts` is noise.** Anything a
screen depends on goes in `core.ts` and must read like prose. Mixing planted
patterns into generated filler makes the demo impossible to find, and the
planted patterns *are* the demo.

---

## Locked decisions — do not relitigate

Recorded in SCAFFOLD §1 so the reasoning survives into the interview.

| Decision | Choice | Why |
|---|---|---|
| Repo shape | Single Next.js app | Route handlers already run server-side and hold the Bolt driver. A second app buys CORS, two deploy targets, two env sets, zero graded benefit. |
| ORM / OGM | **None** | The core query is path arithmetic over a variable-length path. No OGM expresses that, so raw Cypher gets written anyway — an OGM would only hide the artifact being graded. |
| Type safety | Hand-written types + thin mappers | ~40 lines. Same guarantee, no dependency. |
| API style | REST route handlers | Four read endpoints. tRPC/GraphQL is machinery for a problem that does not exist. |
| Client state | React state + SWR | No global state. Every view derives from one company id and one threshold. |
| Styling | Tailwind v4 + shadcn/ui | shadcn copies source into the repo instead of hiding it in a package, so defaults are overridable. At 48 hours, assembly speed beats novelty. |
| Icons | lucide-react | shadcn's default. One set, never a second. |
| Hosting | Vercel | Zero-config for Next, free tier, preview URLs. |

Revisit only if the app gains writes, auth, or a second API consumer. None are
in scope.

### State management

- **React `useState`** — everything local. Company id, threshold, expanded rows,
  compare selection.
- **SWR** — everything fetched. `keepPreviousData` is what stops the owner list
  flashing empty mid-drag on the threshold slider; `isLoading` feeds the graded
  loading states.
- **No global store.** Redux, Zustand and Jotai are on the do-not-install list.
  If you feel you need one, the state is probably a URL param instead.
- **Never** hold server data in React state that SWR already owns, and never
  hold a pure UI toggle in SWR.

### Do not install

| Package | Why not |
|---|---|
| Prisma, Drizzle, Neogma, neode | No ORM/OGM. Locked. |
| MUI, Chakra, Mantine, HeroUI | shadcn is the component library. Never a second. |
| Heroicons, Phosphor, react-icons, Radix Icons | `lucide-react` covers every icon. Two sets means two visual grammars. |
| Redux, Zustand, Jotai | There is no global state. |
| Framer Motion | One CSS transition on the owner list is the whole motion budget. |
| dotenv | Node's `--env-file*` covers it. |
| axios | `fetch` is built in. |
| @testing-library/*, jsdom | Component tests are explicitly not wanted — see Testing. |

No visualisation library is denied. `@xyflow/react` + `@dagrejs/dagre` draw the
supplementary ownership diagram; `d3`, `cytoscape` and `react-force-graph` are
available too, and were passed over on the requirement rather than on a rule —
FR-045 forbids physics, and their layouts are simulations. See R24.

Adding a dependency outside this list is a decision you have to defend in the
interview. Check SCAFFOLD §4 first.

---

## Next 16 specifics

The framework moved and older samples are wrong. Two that bite here:

**`params` is a Promise.** In every dynamic route handler *and* every dynamic
page. So is `searchParams`.

```ts
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
}
```

**Turbopack is the default for `next build`, not just `next dev`.** If a build
behaves oddly, that is the first variable, not webpack config.

`AGENTS.md` (imported at the top of this file) is written by `next dev` and
points at `node_modules/next/dist/docs/`. Read the relevant guide there before
writing framework code — this Next version has breaking changes relative to
most training data. Committing that file's block alongside your work keeps the
tree clean; deleting it just re-creates the diff.

---

## Conventions

- **Files:** components `PascalCase.tsx`; everything in `lib/` and `scripts/`
  `camelCase.ts`; route files keep Next's mandated `route.ts` / `page.tsx`.
- **Imports:** absolute `@/…` across module boundaries. Relative imports only
  within one directory (`scripts/seed.ts` → `./seed/core`), and in `scripts/`
  where a standalone `tsx` process runs outside Next's resolver.
- **Barrel exports: no.** No `index.ts` re-export files. Twelve modules do not
  need an index, and barrels make "where does this come from" a two-hop
  question in a codebase whose whole pitch is that you can walk it line by line.
- **Query constants** are `SCREAMING_SNAKE_CASE` and carry their `Q<n>` number.
  The numbering matches `draft.md` §8 — it is shared vocabulary with the
  interview, keep it.
- **Shares are 0–1 fractions everywhere**, converted to percent exactly once, in
  `lib/format.ts`. A `0.25` reaching a component as `25` is a bug.
- **Unused-on-purpose parameters** get a leading underscore; ESLint is
  configured to allow it. Use it for stub signatures, not to silence a real
  warning.
- **`disableLosslessIntegers: true`** is set on the driver. If a `{low, high}`
  object ever appears in `lib/mappers.ts`, that flag has been lost — it breaks
  `JSON.stringify` and is not optional.

---

## Testing

Vitest, `environment: 'node'`, `include: ['{lib,scripts}/**/*.test.ts']`.

**Do not test React components.** No jsdom, no Testing Library, and they are on
the do-not-install list. Per SCAFFOLD §4 the reviewer's doubt is about the data
model, so tests prove the Cypher and the path arithmetic and nothing else. Two
or three real query tests against a local Neo4j container are worth more than
fifty component assertions.

No snapshot tests.

---

## Do not touch

- `package-lock.json` — regenerate via npm, never hand-edit.
- `next-env.d.ts`, `.next/` — generated.
- The `<!-- BEGIN:nextjs-agent-rules -->` block in `AGENTS.md` — rewritten by
  `next dev`.
- `docs/*.md` — the governing spec. Correct it deliberately and say so in the
  commit; do not casually edit it to match what the code happens to do.

---

## Scaffold status — what is real and what is a stub

Real and working:

- Next 16 + Tailwind v4 + ESLint + TypeScript, `npm run build` green
- `lib/neo4j.ts` — driver singleton and `read()`, verbatim from SCAFFOLD §10
- `lib/errors.ts` — driver error → HTTP status, including the CognoDB-paused
  case that must surface as 503, not 500
- `lib/format.ts` — percent helpers
- All five route handlers — real param parsing and validation, `501` bodies
- `scripts/seed.ts` — real connect/reset/teardown wiring, fails with
  `Missing CognoDB credentials. Copy .env.example to .env.local.`
- Vitest config, npm scripts, `.env.example`, gitignore negation

Stubbed, with the slot named and documented:

- `lib/queries.ts` — all eight queries are `TODO` placeholders
- `lib/mappers.ts` — every mapper throws `not implemented`
- `lib/types.ts` — shapes are provisional; reconcile against real projections
- `scripts/seed/{core,background,constraints}.ts` — empty data, no generator
- `app/page.tsx`, `app/company/[id]/page.tsx`, `app/compare/page.tsx` — one
  heading each, boot only

---

## Hand-off — what the scaffold deliberately did not do

`senior-fe-architect` produced structure, config and the data-access layer.
It did **not** do, and must not be asked to do, any of the following:

| Not done | Owner |
|---|---|
| `shadcn init`, `components.json`, `lib/utils.ts` (`cn()`), the ten `components/ui/` primitives | `ui-ux-pro-max` |
| Design tokens — the SCAFFOLD §7 palette, `--flag` / `--flag-foreground` / `--flag-surface`, overriding shadcn's `:root` | `ui-ux-pro-max` |
| Fonts — IBM Plex Sans/Mono via `next/font`. `app/layout.tsx` still carries create-next-app's Geist wiring; replace it wholesale | `ui-ux-pro-max` |
| `lib/icons.ts` — the twelve-icon vocabulary re-exported from `lucide-react` | `ui-ux-pro-max` |
| Every component: `SearchInput`, `ExampleChips`, `OwnerList`, `PathBreakdown`, `ThresholdSlider`, `FlagPanel`, `CompanyFacts`, `CompanyPicker`, and `components/states/*` | `ui-ux-pro-max` |
| Page bodies for landing, company detail, compare | `ui-ux-pro-max` |
| The eight Cypher queries and their mappers | data/feature pass |
| Seed data — scenario and generator | data/feature pass |

Two design rules from SCAFFOLD §7 that the design pass must carry, because they
are meaning rules and not taste:

- **The amber rule.** `--flag` appears **only** on red flags. Not on hover, not
  on a neutral badge, not on a call to action. The moment it shows up somewhere
  neutral it stops meaning anything and the flag panel loses its force.
- **`TriangleAlert` is reserved for flags**, exactly like `--flag`. Colour and
  glyph carry the same meaning and always appear together.

**Skip dark mode.** shadcn writes a `.dark` block; leave it and never toggle it.
The palette is designed for light, and a half-tuned dark theme reads worse than
none. `app/globals.css` currently still has create-next-app's
`prefers-color-scheme: dark` block — that goes when the palette lands.

---

## Adding a feature — checklist

1. Write the Cypher in `lib/queries.ts` as a named `Q<n>_*` const. Nowhere else.
2. Run it against **CognoDB**, not just local Neo4j.
3. Add or reconcile the domain type in `lib/types.ts`.
4. Add the mapper in `lib/mappers.ts`. It is the only place a driver record is
   allowed to exist.
5. Add the route handler. Read params → `read()` → map → return. Wrap in
   `try/catch` with `errorResponse(err)`.
6. Fetch it with SWR from the component. `keepPreviousData: true` on anything
   the threshold slider drives.
7. Handle all four states: loading, empty, not-found, database-error. They are
   graded.
8. If it changes a number's precision, change `lib/format.ts` — not the call
   site.

---

## Definition of done for the scaffold phase

From SCAFFOLD §11. Current state:

- [x] `npm run dev` / `npm run build` serve a page
- [x] `.env.example` committed, `.env.local` ignored, no password in history
- [x] `lib/neo4j.ts` written
- [x] Folder tree created, files stubbed
- [x] `npm run seed` fails cleanly with a useful message when credentials are
      absent
- [ ] Verification query from `draft.md` §5 passed **against CognoDB**
- [ ] A throwaway script runs `PING` through `read()` against CognoDB
- [ ] `components.json`, `lib/utils.ts` (`cn()`), ten `components/ui/`
      primitives — design pass
- [ ] Fonts loading, palette overriding shadcn's `:root`, one element on
      `--primary` and one on `--flag` — design pass
- [ ] `lib/icons.ts` — design pass
- [ ] Repo pushed to GitHub, Vercel connected, env vars set, one successful
      deploy of the empty shell

That last item matters more than it looks. Proving the deploy on day one is the
difference between a build failure being a ten-minute problem and being an
hour-46 catastrophe against a mandatory hosted-demo requirement.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
`specs/001-beneficial-ownership-explorer/plan.md`.

Its design artifacts sit beside it and are the authority on their own subject:

| Artifact | Answers |
|---|---|
| `specs/001-beneficial-ownership-explorer/spec.md` | Requirements, user stories, success criteria |
| `specs/001-beneficial-ownership-explorer/research.md` | Decisions R1–R24, including where the scaffold stubs are wrong |
| `specs/001-beneficial-ownership-explorer/data-model.md` | Graph schema, seed dataset, reconciled `lib/types.ts` shapes |
| `specs/001-beneficial-ownership-explorer/contracts/rest-api.md` | The five route handlers, request and response shapes |
| `specs/001-beneficial-ownership-explorer/contracts/cypher-queries.md` | The eight queries verbatim, with their amendments to `draft.md` §8 |
| `specs/001-beneficial-ownership-explorer/quickstart.md` | How to run and the eighteen validation scenarios (V1–V18; V15–V18 apply only if the diagram ships) |
| `specs/001-beneficial-ownership-explorer/tasks.md` | 91 tasks grouped by user story, each carrying its commit and owner |
| `specs/001-beneficial-ownership-explorer/commits.md` | 75 commits, one owning agent and one gate each, plus the standing agent briefs |

**Two agents build this, split by who owns the file** (research R23). `/ui-ux-pro-max` owns the
design system, the ten primitives, every visual component, in-component copy, and the
accessibility and 375px passes — 23 commits. `/senior-fe-engineer` owns Cypher, mappers, route
handlers, page wiring, SWR, seed scripts, tests, build gates and the README — 52 commits. The
standing brief for each is in `commits.md` and is inherited by every commit that agent owns; do
not restate it per commit, and do not let the "modern AI-company surface" brief reinterpret the
amber rule, the no-dark-mode rule, or the denied-dependency list.

**Known scaffold drift, resolved by the plan — do not implement the stubs as written.**
`lib/queries.ts` Q3–Q6 are misnumbered against `docs/wexa-ai-draft.md` §8; `lib/types.ts`
`PathHop` cannot represent a chain (n+1 nodes, n stakes) and its `FlagKind` names flags the
spec does not define; `app/api/compare/route.ts` allows 5 companies, reads `ids` where the
contract says 4 and `companyIds`, and does not deduplicate them; `vitest.config.ts` never
loads `.env.local`, so the two query tests skip and the suite reports green having proved
nothing. See research R1, R2, R5, R12 and R13.

**Design defects found in review, corrected in the contracts — the drafted Cypher in
`docs/wexa-ai-draft.md` §8 is wrong in five places.** Q7's `toLower(c.name) CONTAINS` cannot
use an index and its `ORDER BY c.isBidder DESC` ranks null-valued companies *above* the
bidders, because Neo4j sorts nulls first under `DESC`; Q8's two sibling `OPTIONAL MATCH`es are
a cartesian product; Q1 bounds rows but not the `paths` array inside them; six queries pair a
`LIMIT` with a non-total `ORDER BY`. All five pass on a small hand-made graph and fail on the
seeded one. See research R16, R19, R3 and R20, and take the Cypher from
`specs/001-beneficial-ownership-explorer/contracts/cypher-queries.md`, not from `draft.md` §8.
<!-- SPECKIT END -->
