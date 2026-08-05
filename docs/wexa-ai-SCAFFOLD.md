# Scaffold — Ownership Trace

Companion to `draft.md`. That document says *what* to build; this one says how to
stand the repo up. Run through this first, in order.

---

## 1. Decisions already locked

Do not relitigate these. They are recorded here so the reasoning survives into
the follow-up interview.

| Decision | Choice | Why |
|---|---|---|
| Repo shape | **Single Next.js app** | Route handlers already run server-side and hold the Bolt driver. A second app buys CORS, two deploy targets, and two env sets for zero graded benefit. |
| ORM / OGM | **None** | The core query is path arithmetic over a variable-length path. No OGM expresses that, so raw Cypher gets written either way. An OGM would only hide the artifact being graded. |
| Type safety | Hand-written types + thin mappers | ~40 lines total. Gives the same guarantee without a dependency. |
| API style | REST route handlers | Four read endpoints. tRPC/GraphQL is machinery for a problem that does not exist here. |
| State | React state (+ SWR for fetching) | No global state in this app. Every view is derived from one company id and one threshold. |
| Styling | Tailwind v4 + **shadcn/ui** | shadcn copies source into the repo rather than hiding it behind a package, so its defaults can be overridden freely. At 48 hours, speed of assembly beats novelty — the distinctiveness budget goes into the path breakdown and the token palette instead. |
| Icons | **lucide-react** | shadcn's default. One set, no second library. |
| Hosting | Vercel | Zero-config for Next, free tier, instant preview URLs. |

**Revisit if:** the app gains writes, auth, or a second consumer of the API. None
of those are in scope for this assignment.

> **Amended after v1.0.0 — the State row.** SWR shipped through the whole build and was
> replaced with `@tanstack/react-query` afterwards, on the maintainer's explicit call. The
> rest of the row stands: there is still no global state, and every view still derives from
> one company id and one threshold. Fetching now goes through one hook per endpoint in
> `api/`, and components neither call `useQuery` nor name a URL. The reasoning, including
> the admission that SWR was sufficient and the swap bought uniformity rather than a missing
> capability, is in `CLAUDE.md` under Stack, and the reversal is logged as C77 in
> `specs/001-beneficial-ownership-explorer/commits.md`. Every other row in this table is
> unchanged and still locked.

---

## 2. Version baseline

Verified August 2026:

| Package | Version | Note |
|---|---|---|
| Next.js | **16.2.x** | Turbopack is the default bundler for dev *and* build. React 19.2. |
| React | 19.2 | Comes with Next 16. |
| Tailwind CSS | **v4** | Oxide engine. CSS-first config — there is no `tailwind.config.js` by default. |
| neo4j-driver | **^5.28.0** | Pin to 5.x. See below. |
| Node | 22 LTS or newer | `--env-file` is built in, which the seed script uses. |

### Why neo4j-driver 5.x and not 6.x

The driver has shipped a 6.x line that adds Bolt 6.0 support. CognoDB documents
support for **Bolt 5.0–5.4**. Drivers negotiate protocol version at handshake so
6.x would very likely fall back cleanly, but the driver project's own policy is
that breaking API changes are allowed across a major version. On a 48-hour clock,
against a managed database with almost no public troubleshooting material, that
is not a risk worth taking for zero upside.

Pin it: `"neo4j-driver": "^5.28.0"`.

If you later confirm 6.x works against CognoDB, note it in the README as a
verified compatibility finding. That is a good interview detail.

### First action

Versions move. Before writing anything, confirm what actually landed:

```bash
npx next --version
npm ls neo4j-driver tailwindcss react
```

If Next resolved to something other than 16.x, or Tailwind to v3, stop and adjust
this document rather than fighting the scaffold.

---

## 3. Create the project

```bash
npx create-next-app@latest ownership-trace \
  --typescript \
  --tailwind \
  --app \
  --eslint \
  --src-dir=false \
  --import-alias "@/*"

cd ownership-trace
```

Flag notes:

- `--src-dir=false` — keeps `app/`, `lib/`, `components/` at the root. Fewer path
  segments, and it matches the tree in section 5.
- `--import-alias "@/*"` — every import in `draft.md` assumes `@/lib/...`.

Answer **no** to Turbopack prompts only if one appears asking to opt *out*; the
default is correct.

---

## 4. Dependencies

### Step 1 — shadcn init

```bash
npx shadcn@latest init
```

Answer **Neutral** for the base color. The palette gets overridden in section 7
anyway, and Neutral is the cleanest starting point to override.

The CLI runs preflight checks, detects Next.js, validates that Tailwind is v4,
validates the `@/*` alias, writes `components.json`, injects CSS variables into
`app/globals.css`, and creates `lib/utils.ts` with the `cn()` helper. It also
installs `lucide-react`, `clsx`, `tailwind-merge` and `class-variance-authority`
as transitive dependencies.

### Step 2 — add only the components actually used

```bash
npx shadcn@latest add button input slider badge card skeleton separator collapsible checkbox alert
```

That is the whole list. Ten components cover every screen in `draft.md`.

| Component | Used for |
|---|---|
| `input` + `button` | Search, retry actions |
| `slider` | Threshold control |
| `badge` | Jurisdiction codes, "new at this threshold", bidder marker |
| `card` | Owner rows, flag cards, company facts |
| `skeleton` | Loading states (graded) |
| `separator` | The rule above the multiplication total |
| `collapsible` | Expanding an owner into their paths |
| `checkbox` | Compare view multi-select |
| `alert` | Database-unreachable state |

Do not run `add` again for anything else without checking it against a screen in
`draft.md` §10. Every extra component is code you have to be able to explain.

### Step 3 — remaining dependencies

```bash
npm i neo4j-driver@^5.28.0 @tanstack/react-query
npm i -D tsx
```

| Package | Runtime? | Why it earns its place |
|---|---|---|
| `neo4j-driver` | yes | The Bolt driver. The assignment explicitly requires the official driver. |
| `@tanstack/react-query` | yes | The threshold slider refetches on every change. `placeholderData: keepPreviousData` stops the owner list flashing empty mid-drag, and `isLoading` feeds the graded loading states. ~13 kB. |
| `tsx` | dev | Runs `scripts/seed.ts` directly without a build step. |

> **Amended after v1.0.0.** This step originally installed `swr`, at ~4 kB, and the whole
> build shipped on it. The line above is what a fresh scaffold should now run. The extra
> ~9 kB bought a uniform per-endpoint hook layer, not a capability SWR lacked — see the
> amendment under §1.

`clsx` is no longer listed separately — shadcn pulls it in and re-exports the
combined helper as `cn()` from `lib/utils.ts`. Use `cn()`, not raw `clsx`.

Everything else ships with `create-next-app`: `next`, `react`, `react-dom`,
`typescript`, `tailwindcss`, `@tailwindcss/postcss`, `eslint`, and the `@types/*`.

### Step 4 — the ownership diagram, and only when Story 6 is reached

```bash
npm i @xyflow/react @dagrejs/dagre
```

| Package | Runtime? | Why it earns its place |
|---|---|---|
| `@xyflow/react` | yes | Renders the supplementary ownership diagram (spec User Story 6, FR-038 to FR-049). Peer range is `react: >=17`, so React 19.2 is in scope. |
| `@dagrejs/dagre` | yes | Layered DAG layout, synchronous and deterministic. FR-045 requires a deterministic arrangement with no physics; this is what supplies it. |

Do **not** install these during Stories 1 to 5. FR-039 gates the diagram behind
the path breakdown, the flags panel and the compare view being finished, and
`draft.md` §14 permits a supplementary graph only at that point. Installing early
adds two runtime dependencies to a build that does not reference them.

Both arrive with defaults this product forbids — dragging, panning, zooming,
minimaps, freely positioned nodes. FR-045 and FR-046 require a fixed
deterministic arrangement, so those are switched off explicitly rather than
inherited. Accessibility is not delegated either: FR-049 owes a text description
of the structure to assistive technology whatever the library provides.

No visualisation library is on the deny list below. FR-045's determinism
requirement is what constrains the choice: `d3`, `cytoscape` and
`react-force-graph` are all available, and all lose on that requirement rather
than on a rule, because their layouts are physics simulations. Full comparison in
`specs/001-beneficial-ownership-explorer/research.md` R24.

### Optional, only if time allows

```bash
npm i -D vitest
```

Two or three tests against the Cypher queries, run over a local Neo4j container.
Section 13 of `draft.md` lists this as upside, not baseline. Do not test React
components — the reviewer's doubt is about the data model, so prove it there.

### Do not install

| Package | Why not |
|---|---|
| Prisma, Drizzle, Neogma, neode | Section 1. |
| MUI, Chakra, Mantine, HeroUI | shadcn is already in. Never a second component library. |
| Any second icon set (Heroicons, Phosphor, react-icons, Radix Icons) | `lucide-react` arrives with shadcn and covers every icon this app needs. Two sets means two visual grammars. |
| Redux, Zustand, Jotai | There is no global state. One company id and one number. |
| Framer Motion | One CSS transition on the owner list is the entire motion budget. |
| dotenv | Node 22's `--env-file` covers it. |
| axios | `fetch` is built in. |

---

## 5. Folder structure

```
ownership-trace/
├── app/
│   ├── layout.tsx                    fonts, <html>, global shell
│   ├── page.tsx                      landing: search + example chips
│   ├── globals.css                   Tailwind import + @theme tokens
│   ├── company/
│   │   └── [id]/
│   │       └── page.tsx              company detail
│   ├── compare/
│   │   └── page.tsx                  compare bidders
│   └── api/
│       ├── companies/
│       │   ├── route.ts              GET  ?q=          → Q7 search
│       │   └── [id]/
│       │       ├── route.ts          GET               → Q8 detail
│       │       ├── owners/
│       │       │   └── route.ts      GET  ?threshold=  → Q1
│       │       └── flags/
│       │           └── route.ts      GET  ?threshold=  → Q4 + Q5 + Q6
│       └── compare/
│           └── route.ts              POST              → Q2 + Q3
│
├── components/
│   ├── ui/                           shadcn primitives, CLI-generated
│   │   ├── button.tsx                do not hand-edit unless restyling
│   │   ├── input.tsx
│   │   ├── slider.tsx
│   │   ├── badge.tsx
│   │   ├── card.tsx
│   │   ├── skeleton.tsx
│   │   ├── separator.tsx
│   │   ├── collapsible.tsx
│   │   ├── checkbox.tsx
│   │   └── alert.tsx
│   ├── SearchInput.tsx
│   ├── ExampleChips.tsx
│   ├── OwnerList.tsx
│   ├── PathBreakdown.tsx             ← the signature element
│   ├── ThresholdSlider.tsx
│   ├── FlagPanel.tsx
│   ├── CompanyFacts.tsx
│   ├── CompanyPicker.tsx             compare view multi-select
│   └── states/
│       ├── OwnerListSkeleton.tsx
│       ├── EmptyState.tsx
│       ├── NotFound.tsx
│       └── DatabaseError.tsx
│
├── lib/
│   ├── utils.ts                      cn() helper, CLI-generated
│   ├── neo4j.ts                      driver singleton + read() helper
│   ├── queries.ts                    every Cypher string, exported consts
│   ├── types.ts                      domain types
│   ├── mappers.ts                    record → domain type
│   ├── format.ts                     percent formatting, one place
│   ├── icons.ts                      the icon vocabulary, single source
│   └── errors.ts                     driver error → HTTP status
│
├── scripts/
│   ├── seed.ts                       entry point, --reset flag
│   └── seed/
│       ├── core.ts                   the ~60 hand-written scenario nodes
│       ├── background.ts             generator for ~3,000 filler companies
│       └── constraints.ts            constraint + index DDL
│
├── .env.example
├── .env.local                        gitignored
├── README.md
└── package.json
```

### Why this shape

**One file owns one concern.** A reviewer can point at any path and you answer in
a sentence. That is literally the grading criterion: *"a codebase you would be
comfortable walking us through line by line."*

**All Cypher lives in `lib/queries.ts`.** Not scattered through route handlers.
When the reviewer asks to see the queries, you open one file. This is the single
highest-value structural decision in the repo.

**Route handlers stay thin.** Read params, call `read()`, map, return. If a
handler grows past ~20 lines, logic has leaked into the wrong layer.

**`scripts/seed/` is split by intent.** `core.ts` is the story and should be
readable prose-like data. `background.ts` is a generator. Mixing them makes the
planted patterns impossible to find, and those patterns are the demo.

---

## 6. Configuration files

### `.env.example` — commit this

```bash
COGNODB_URI=bolt+s://<instance-id>.databases.cognodb.com
COGNODB_USER=cognodb
COGNODB_PASSWORD=
```

The host is `.com`, not the `.cloud` the brief states. Correction and evidence in
`docs/wexa-ai-draft.md` §5 and in `CLAUDE.md` "Environment".

### `.env.local` — never commit

Real values from the CognoDB console. Confirm `.gitignore` already carries
`.env*` (create-next-app adds it) and that `.env.example` is force-added:

```bash
git add -f .env.example
```

### `package.json` scripts

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint",
    "seed": "tsx --env-file=.env.local scripts/seed.ts",
    "seed:reset": "tsx --env-file=.env.local scripts/seed.ts --reset"
  }
}
```

The `--env-file` flag matters. Next loads `.env.local` automatically for the app,
but a standalone `tsx` script does not — without it the seed script gets
`undefined` for every credential and fails with a confusing connection error.

### `tsconfig.json`

`create-next-app` sets the `@/*` alias already. Verify it, since every import in
`draft.md` depends on it:

```json
{
  "compilerOptions": {
    "paths": { "@/*": ["./*"] }
  }
}
```

---

## 7. Design tokens (Tailwind v4)

Tailwind v4 is CSS-first — there is no `tailwind.config.js`. shadcn init has
already written its own variable set into `app/globals.css`: a `:root` block of
raw values and an `@theme inline` block mapping them to `--color-*` utilities.

**Do not build a parallel token system alongside it.** Override shadcn's `:root`
values with the palette instead, then append the two tokens shadcn has no concept
of. One system, one place.

```css
/* app/globals.css — replace the values shadcn generated */

:root {
  --background: #FBFBFA;          /* registry paper */
  --foreground: #1C1F1E;          /* ink */
  --card: #FFFFFF;
  --card-foreground: #1C1F1E;
  --muted: #F2F3F1;
  --muted-foreground: #5C625F;
  --border: #DBDCD8;
  --input: #DBDCD8;

  --primary: #2F6B60;             /* institutional blue-green */
  --primary-foreground: #FBFBFA;
  --accent: #E4EDEA;
  --accent-foreground: #24534B;
  --ring: #2F6B60;

  /* Not part of shadcn's set — added for this app */
  --flag: #A8620E;
  --flag-foreground: #F7EDDF;
  --flag-surface: #F7EDDF;
}

@theme inline {
  /* shadcn's existing mappings stay as they are; append these */
  --color-flag: var(--flag);
  --color-flag-foreground: var(--flag-foreground);
  --color-flag-surface: var(--flag-surface);

  --font-sans: var(--font-plex-sans), ui-sans-serif, system-ui;
  --font-mono: var(--font-plex-mono), ui-monospace, monospace;
}
```

**The amber rule.** `--flag` appears only on red flags. Not on hover, not on a
badge, not on a call to action. The moment it shows up somewhere neutral, it
stops meaning anything, and the flag panel loses its force.

**Skip dark mode.** shadcn init writes a `.dark` block. Leave it at the defaults
and never toggle it. A half-tuned dark theme reads worse than no dark theme, and
the palette above is designed for light. If time somehow remains at hour 44,
there are better uses for it.

### Fonts

Load with `next/font` in `app/layout.tsx`:

```ts
import { IBM_Plex_Sans, IBM_Plex_Mono } from 'next/font/google'

const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-sans',
})

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
})
```

IBM Plex is the subject-grounded choice: it was drawn for corporate
documentation, which is exactly the world this tool lives in. Mono carries every
number — identifiers, jurisdiction codes, percentages, and the multiplication
chains. That is not decoration; it is what makes the digits in the path
breakdown line up.

Alternative pairing if you want more edge: Archivo + JetBrains Mono. Pick one and
commit.

### Icons

`lucide-react` arrives with shadcn. Do not add a second set.

Declare the vocabulary once in `lib/icons.ts` and import from there everywhere.
Re-importing straight from `lucide-react` across twelve files is how the same
concept ends up with three different glyphs.

```ts
// lib/icons.ts
export {
  Search,            // search input
  X,                 // clear search
  ChevronRight,      // collapsed owner row
  ChevronDown,       // expanded owner row
  User,              // a Person node
  Building2,         // a Company node
  Landmark,          // jurisdiction
  TriangleAlert,     // red flags — nothing else
  RefreshCw,         // retry after a database error
  GitCompare,        // compare view
  Equal,             // the total line in a path breakdown
  Check,             // selected in the compare picker
} from 'lucide-react'
```

Twelve icons. If a thirteenth is needed, the screen probably wants clearer words
instead.

**Rules.**

- **`TriangleAlert` is reserved for flags**, exactly like `--flag`. Colour and
  glyph carry the same meaning, and they always appear together.
- **`User` versus `Building2` does real work.** A path reads
  `Person → Company → Company → Company`. Marking node type with a glyph lets a
  non-technical reader see where the human sits without parsing the names. This
  is the one place icons genuinely earn their space in this app.
- **Size:** `size-4` inline with text, `size-5` maximum for a section heading,
  `size-8` only inside an empty state. Never larger.
- **Colour comes from the parent** via `currentColor`. Never hardcode a fill.
- **Accessibility:** decorative icons get `aria-hidden="true"`. Any icon-only
  button gets an `aria-label`. This is cheap and the assignment grades UI
  quality.
- **No icons in the path breakdown chain itself** beyond the node-type glyph. That
  component is the signature element and its power comes from restraint.

---

## 8. Corrections to `draft.md`

Next 16 invalidates two code samples in the earlier document. Use these instead.

### `params` is a Promise

```ts
// app/api/companies/[id]/owners/route.ts
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const threshold = Number(new URL(req.url).searchParams.get('threshold') ?? 0.25)
  // ...
}
```

The same applies to page components: `params` and `searchParams` are both
Promises and must be awaited. Every route handler and dynamic page in the tree is
affected.

### Driver version

`draft.md` §4 says "neo4j-driver". Pin it to `^5.28.0` per section 2 above.

### Next version

`draft.md` §4 says Next.js 15. It is Next.js 16.

---

## 9. Local development loop

CognoDB free tier is small and may pause when idle. Iterating directly against it
is slow and fragile.

Run Neo4j locally for the build loop:

```bash
docker run -d --name ot-dev \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/devpassword \
  neo4j:5
```

Then `.env.local` for day-to-day work:

```bash
COGNODB_URI=bolt://localhost:7687
COGNODB_USER=neo4j
COGNODB_PASSWORD=devpassword
```

**The trap:** local Neo4j supports things CognoDB may not. If you build for two
days locally and only point at CognoDB at the end, you find out too late.

Guard against it:

1. Run the section 5 verification query from `draft.md` against **CognoDB**
   before anything else.
2. After each of the eight queries in `draft.md` §8 is written, run that query
   once against CognoDB before moving on.
3. Seed CognoDB and do a full click-through by the end of day one, not day two.

---

## 10. `lib/neo4j.ts`

Write this first. Everything depends on it.

```ts
import neo4j, { type Driver } from 'neo4j-driver'

let driver: Driver | undefined

export function getDriver(): Driver {
  if (!driver) {
    const { COGNODB_URI, COGNODB_USER, COGNODB_PASSWORD } = process.env
    if (!COGNODB_URI || !COGNODB_USER || !COGNODB_PASSWORD) {
      throw new Error('Missing CognoDB credentials. Copy .env.example to .env.local.')
    }
    driver = neo4j.driver(
      COGNODB_URI,
      neo4j.auth.basic(COGNODB_USER, COGNODB_PASSWORD),
      {
        maxConnectionPoolSize: 10,
        disableLosslessIntegers: true,
        connectionAcquisitionTimeout: 10_000,
      }
    )
  }
  return driver
}

export async function read<T = Record<string, unknown>>(
  query: string,
  params: Record<string, unknown> = {}
): Promise<T[]> {
  const session = getDriver().session()
  try {
    const res = await session.executeRead(tx => tx.run(query, params))
    return res.records.map(r => r.toObject() as T)
  } finally {
    await session.close()
  }
}
```

The module-level `driver` is the singleton. Without it, every serverless
invocation opens a fresh pool and the 200-connection ceiling arrives fast.

`disableLosslessIntegers: true` is not optional — without it integers come back
as `{low, high}` objects that break `JSON.stringify`.

The explicit env check turns a confusing connection timeout into a message that
says what to do.

---

## 11. Scaffold definition of done

Before starting feature work, all of these must be true:

- [ ] `npm run dev` serves a page
- [ ] Verification query from `draft.md` §5 passed **against CognoDB**
- [ ] `.env.example` committed, `.env.local` ignored, no password in git history
- [ ] `lib/neo4j.ts` written; a throwaway script runs `RETURN 1` through `read()`
      successfully against CognoDB
- [ ] Folder tree from section 5 created, even if files are stubs
- [ ] `components.json` present, `lib/utils.ts` exporting `cn()`, the ten
      components from §4 added under `components/ui/`
- [ ] Fonts loading, shadcn `:root` values overridden with the palette, one
      element visibly using `--primary` and one using `--flag`
- [ ] `lib/icons.ts` created and re-exporting from `lucide-react`
- [ ] `npm run seed` executes and fails cleanly with a useful message when
      credentials are absent
- [ ] Repo pushed to GitHub, Vercel project connected, env vars set in Vercel,
      one successful deploy of the empty shell

That last item matters more than it looks. Deploying an empty shell on day one
means the deploy is already proven. Discovering a build failure at hour 46,
with a mandatory hosted-demo requirement, is how people fail this assignment.

---

## 12. Suggested first commits

Small commits with clear messages. The reviewer reads history.

```
chore: scaffold next 16 + tailwind v4
chore: add neo4j driver, env config, connection singleton
feat: constraints and seed script skeleton
feat: core scenario seed data
feat: background company generator
feat: beneficial owner query and api route
feat: company detail page with owner list
feat: path breakdown component
feat: threshold slider
feat: compare view
feat: loading, empty and error states
docs: readme, data model diagram, screenshots
```
