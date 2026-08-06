# Ownership Trace

Trace beneficial ownership through layered corporate structures. Enter a
company, see who ultimately controls it, at an adjustable disclosure threshold,
with the multiplication chain shown rather than hidden.

Next.js 16 (App Router, Turbopack) · React 19 · Tailwind v4 · CognoDB over Bolt.

**Live: [ownership-trace.vercel.app](https://ownership-trace.vercel.app/)**

---

## What it looks like

Search a company, or start from one of the four bidders.

![Landing page with the search field and the four bidder chips](docs/screenshots/01-landing.jpg)

![Search results after typing "harbor"](docs/screenshots/02-search.jpg)

Expanding an owner writes out every chain and its multiplication. Robert Chen
reaches Cascadia twice: `0.80 × 0.60 × 0.55 = 26.4%` and `0.45 × 0.30 = 13.5%`,
summing to 39.9%.

![Robert Chen expanded, showing both chains and the arithmetic](docs/screenshots/03-path-breakdown.jpg)

The same result as a diagram — supplementary, never the primary view, and drawn
from the already-fetched result rather than a second query.

![The ownership diagram for Cascadia, Robert Chen at the top and both routes down to the company](docs/screenshots/04-diagram.jpg)

Red flags. Diane Okafor holds 27% of Harborline with no single chain above 9%,
and a dormant shell holds shares directly.

![The flags panel on Harborline, sub-threshold aggregation and a dormant shareholder](docs/screenshots/05-flags.jpg)

Compare the bidders and the shared owner falls out: Robert Chen controls two of
the four, and the chains meet at Meridian Asset Group.

![The compare view, Robert Chen holding Cascadia at 39.9% and Summit Ridge at 29.1%](docs/screenshots/06-compare.jpg)

---

## The problem this answers

A transit authority is awarding a construction contract to one of four bidders.
Each bidder is owned through layers of holding companies. Three questions decide
whether the award is safe, and none of them can be answered from a filing:

1. **Who ultimately controls this company?** Not the shareholder on the
   register — the person at the end of the chain.
2. **Do two bidders answer to the same person?** Companies that look unrelated
   on paper can meet three layers up.
3. **What is being kept just under the line?** A person with three separate 9%
   chains controls 27% and appears on no disclosure form.

The product's whole claim is that it *shows the arithmetic*. Expanding an owner
gives you this, and a reader who has never heard the phrase "beneficial
ownership" can check it:

```
Robert Chen
  └ 80%  Meridian Asset Group
      └ 60%  Pacific Holdings LLC
          └ 55%  Cascadia Infrastructure LLC
  = 0.80 × 0.60 × 0.55 = 26.4%
```

Robert Chen reaches Cascadia a second way (`0.45 × 0.30 = 13.5%`), so his
effective control is **39.9%** across two chains.

---

## Why a graph database

The core question is *path arithmetic over a variable-length path*: multiply the
stakes down each route from a person to a company, then sum across every route
they hold. In Cypher that is one query:

```cypher
MATCH path = (o:Person)-[:OWNS*1..6]->(:Company {id: $companyId})
WITH o, path,
     reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS pathPercent
WITH o, sum(pathPercent) AS effective, collect({…}) AS allPaths
WHERE effective >= $threshold
```

In SQL the same question needs a recursive CTE that carries a running product
and an array of visited nodes, and the depth is either hard-coded into the
recursion or unbounded. `Q2_SHARED_OWNERS` — *which people control more than one
of these four companies, and where do their chains meet* — is worse again: it is
a self-join over an unknown number of levels, per company, then an intersection.

There is **no ORM and no OGM**. Nothing expresses `reduce()` over
`relationships(path)`, so raw Cypher gets written anyway; an OGM would only hide
the artifact that matters. Types are hand-written and the mappers are shape
assertions, about forty lines in total.

---

## Data model

```mermaid
erDiagram
    PERSON ||--o{ OWNS : "holds"
    COMPANY ||--o{ OWNS : "holds"
    OWNS }o--|| COMPANY : "of"
    PERSON ||--o{ DIRECTOR_OF : "sits on"
    DIRECTOR_OF }o--|| COMPANY : "board of"
    COMPANY ||--o| REGISTERED_IN : "registered"
    REGISTERED_IN }o--|| JURISDICTION : "in"

    PERSON {
        string id PK
        string name
        string nationality
    }
    COMPANY {
        string id PK
        string name
        string nameLower "denormalised, searched by Q7"
        string jurisdiction
        int    incorporated
        string status "active | dormant"
        bool   isBidder
    }
    JURISDICTION {
        string code PK
        string name
        bool   isOffshore
    }
    OWNS {
        float percent "0–1 fraction, never 0–100"
        int   since
    }
    DIRECTOR_OF {
        string role
        int    since
    }
```

Three invariants carry the whole model:

- **`percent` is a 0–1 fraction.** Seeding `80` instead of `0.8` makes a
  three-hop chain evaluate to `264000` rather than `0.264`. Conversion to a
  percentage happens exactly once, in `lib/format.ts`.
- **`OWNS` targets only a `Company`**, so a `Person` is always the head of a
  chain and never an intermediate.
- **Optional properties do not exist.** `isBidder`, `isOffshore` and `nameLower`
  are written on every node of their label. A single company seeded without
  `isBidder` would sort *above* all four bidders in search, because nulls order
  first under `DESC`.

The seed is two layers: ~60 hand-authored scenario nodes in
`scripts/seed/core.ts` that read like prose, and ~3,000 generated background
companies plus ~1,200 people in `scripts/seed/background.ts`. The generator uses
a **seeded LCG with a fixed constant** — with `Math.random()` a re-seed would
mint new ids and double the graph while appearing idempotent, because everything
is written with `MERGE`.

**All data is synthetic. Every company, person and shareholding is fictional**,
and the interface says so on every page.

---

## The eight queries

All of them live in `lib/queries.ts`. Not in a route handler, not in a
component, not in the seed. When a reviewer asks to see the queries, you open
one file.

| # | Constant | Answers | Cap |
|---|---|---|---|
| Q1 | `Q1_BENEFICIAL_OWNERS` | Who ultimately controls this company, and by which chains | 50 owners, 20 chains each |
| Q2 | `Q2_SHARED_OWNERS` | Which people control more than one of the compared companies | 10 |
| Q3 | `Q3_MEETING_POINT` | Where one person's chains to those companies converge | 5 |
| Q4 | `Q4_SUB_THRESHOLD_AGGREGATION` | Owners whose every chain is below the line but whose total is not | 20 |
| Q5 | `Q5_CIRCULAR_OWNERSHIP` | Ownership that loops back to this company | 5 |
| Q6 | `Q6_DORMANT_SHAREHOLDER` | Dormant shells holding shares directly | 10 |
| Q7 | `Q7_SEARCH_COMPANIES` | Company search by name fragment | 20 |
| Q8 | `Q8_COMPANY_DETAIL` | Facts, directors, direct shareholders | 1 |

Four decisions inside them are worth defending out loud:

**The threshold is applied after summing, never before.** `WHERE effective >=
$threshold` sits after `sum(pathPercent)`. Filtering chains individually first
would hide exactly the pattern the tool exists to find — Q4 exists to prove the
difference matters.

**`ORDER BY pathPercent DESC` sits before the aggregation.** That is what makes
`collect` emit chains largest-first, so `allPaths[0..20]` keeps the twenty that
matter. `effective` is still summed over *every* chain: slicing the payload must
not change the arithmetic. The client displays `pathCount`, not `paths.length`,
because those two diverge precisely when the number matters most.

**Every `LIMIT` is paired with a total `ORDER BY`.** An ordering with ties is a
nondeterministic truncation, which is how a demo scenario passes locally and
names a different entity in front of an interviewer.

**Search is indexable.** `c.nameLower CONTAINS toLower($q)`, never
`toLower(c.name) CONTAINS …` — a function applied to the property makes the
predicate unindexable and turns the most-hit query into a full label scan plus
3,000 `toLower` calls per keystroke.

---

## CognoDB compatibility

**Verified against the live instance on 2026-08-05.** CognoDB speaks Bolt 5.4
and is Neo4j-compatible, but it is not Neo4j, and four differences changed the
code. Each was found by running the query against CognoDB before writing the
next one, which is the practice this repo is built around.

| Finding | Impact | What the code does |
|---|---|---|
| **The URI host ends in `.com`, not `.cloud`.** The `cognodb.cloud` zone does not resolve at any level; `<instance-id>.databases.cognodb.com` resolves and completes a Bolt 5.4 handshake. | The brief's URI fails with a DNS error that reads nothing like a credentials problem. | Use the URI the console gives you verbatim. |
| **Variable-length expansion is node-unique, not relationship-unique.** A `*1..6` path may not revisit a node, so it can never return to the node it started from. | Termination is *more* strongly guaranteed than a relationship-isomorphism argument gives you — but a cycle written as `(c)-[:OWNS*2..6]->(c)` returns **nothing, ever**. | `Q5_CIRCULAR_OWNERSHIP` is a bounded walk **away** from the subject plus one explicit hop back: `(c)-[rels:OWNS*1..5]->(:Company)-[:OWNS]->(c)`. Same `*2..6` bound, expressed in two segments. |
| **A `path` variable bound to a multi-segment pattern captures only the last segment.** `nodes(path)` on a mixed pattern returns two nodes rather than the whole route. A var-length *relationship* variable, however, binds to a Path covering its own segment. | The obvious rewrite of Q5 silently returns a two-element cycle. | Q5 reconstructs the loop from `nodes(rels) + [c]`. Every other query uses a single var-length segment, where `path`, `nodes()`, `relationships()` and `reduce()` all behave exactly as documented. |
| **`DISTINCT` does not collapse rows carrying equal lists of node values**, though it does collapse equal lists of strings. `CREATE TEXT INDEX` and `CALL … IN TRANSACTIONS` are syntax errors, and `EXPLAIN` returns no plan rows. | Two parallel `OWNS` edges would duplicate a cycle row; the specified index kind cannot be created; the specified batched teardown cannot run; index usage cannot be read off a plan. | Q5 takes `DISTINCT` over the id and name lists. The index is a range index on `nameLower` (see below). Teardown batches in `scripts/seed.ts` instead, 1,000 nodes per round trip. |

**On the search index.** The design called for a `TEXT` index on `nameLower`,
because a range index cannot serve `CONTAINS`. CognoDB offers no `TEXT` index
kind, so `CONTAINS` runs as a scan and the range index serves the equality and
prefix lookups instead. Measured on the seeded 3,022-company dataset, a
two-character fragment returns in ~740 ms including network round trip, inside
the 3 s budget — that is the evidence, since there is no plan to read. If the
dataset grew by an order of magnitude this is the first thing that would need
revisiting, probably via `CREATE FULLTEXT INDEX`, which CognoDB does accept.

**Why `neo4j-driver` is pinned to 5.x.** CognoDB documents Bolt 5.0–5.4. The 6.x
line adds Bolt 6.0 and is allowed to break API across a major. It would probably
negotiate down cleanly, but "probably" against a managed database with thin
public troubleshooting material is not a trade worth making here.

**The free tier is c0**: 0.5 vCPU burstable, 256 MB RAM, 1 GB disk, and it
pauses when idle. That drives real decisions rather than being trivia — every
variable-length pattern is bounded, every query carries a `LIMIT`, the driver
pool is capped at 10, the seed writes in batches of 500, and a 503 is treated as
normal operation with a 2 s / 4 s / 8 s retry rather than as an outage.

It is also why the endpoints carry a per-IP request budget (`lib/rateLimit.ts`):
120 reads a minute, and a tenth of that for `POST /api/compare`, because one
compare request is Q2 plus up to ten Q3 traversals and a loop of them would hold
the whole connection pool. Callers over budget get a 429 the client does **not**
retry on a timer — retrying your own rate limit is what turns one paused window
into a loop. The counters live in process memory, so on Vercel they are
per-instance and best-effort by construction; the module says so rather than
implying more protection than it offers.

---

## Setup

Requires Node 22 or newer (24 recommended).

```bash
npm install
cp .env.example .env.local   # then fill in the CognoDB credentials
npm run seed                 # constraints + scenario + background data
npm run dev                  # http://localhost:3000
```

```bash
COGNODB_URI=bolt+s://<instance-id>.databases.cognodb.com
COGNODB_USER=cognodb
COGNODB_PASSWORD=<shown once at instance creation>
```

Seeding takes about 35 seconds and is idempotent: re-running leaves the node and
relationship counts unchanged (3,022 companies, 1,218 people, 10 jurisdictions,
3,871 `OWNS`, 3,022 `REGISTERED_IN`, 11 `DIRECTOR_OF`).

For day-to-day iteration you can run Neo4j locally, but **verify every query
against CognoDB as it is written, not at the end** — the four findings above are
all cases where local Neo4j is happy and CognoDB is not:

```bash
docker run -d --name ot-dev \
  -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/devpassword \
  neo4j:5
```

## Commands

| Command | Does |
|---|---|
| `npm run dev` | dev server |
| `npm run build` | production build |
| `npm run start` | serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest (Node environment) |
| `npm run seed` | seed the graph |
| `npm run seed:reset` | tear down, then seed |

## Tests

Four tests, Node environment only. There are **no React component tests** —
jsdom and Testing Library are deliberately absent, because the thing worth
proving here is the data model, not that a button renders.

| Test | Proves |
|---|---|
| `lib/format.test.ts` | Percent precision, and that inclusion is decided on the *unrounded* value — 24.98% displays as "25.0%" and is still excluded at a 25% threshold |
| `lib/queries.test.ts` (Q1) | Robert Chen at 39.9% across two chains of 26.4% and 13.5%, `nodes.length === weights.length + 1`, and that Q1 terminates on the circular structure |
| `lib/queries.test.ts` (Q4) | Diane Okafor at 27% with no single chain above 9%, that Q1 and Q4 agree on her total, and that the flag disappears at a 5% threshold |
| `lib/graph.test.ts` | The diagram model draws a shared entity once, and that the layout is deterministic |

The query tests reach the database through `.env.local`, which
`vitest.config.mts` loads with Vite's `loadEnv`. Without that they would skip and
the suite would report green having proved nothing.

## Folder structure

There is no `src/`. The import alias is `@/*` → repo root.

```
ownership-trace/
├── app/                                 routes, pages, API route handlers
│   ├── layout.tsx                       fonts, <html>, the QueryClientProvider
│   ├── page.tsx                         landing — search + the four bidder chips
│   ├── globals.css                      Tailwind import + @theme tokens
│   ├── error.tsx                        route error boundary
│   ├── global-error.tsx                 root error boundary
│   ├── not-found.tsx                    404
│   ├── company/[id]/
│   │   ├── page.tsx                     company detail — owners, paths, flags, diagram
│   │   └── loading.tsx                  route-level skeleton
│   ├── compare/page.tsx                 compare up to four bidders
│   └── api/                             handler + its query hook, same folder
│       ├── companies/
│       │   ├── route.ts                      GET  ?q=            → Q7
│       │   ├── useFetchCompanies.ts          the hook that calls it
│       │   └── [id]/
│       │       ├── route.ts                  GET                 → Q8
│       │       ├── useFetchCompany.ts
│       │       ├── owners/route.ts           GET  ?threshold=    → Q1
│       │       ├── owners/useFetchOwners.ts
│       │       ├── flags/route.ts            GET  ?threshold=    → Q4+Q5+Q6
│       │       └── flags/useFetchFlags.ts
│       └── compare/
│           ├── route.ts                      POST                → Q2+Q3
│           └── useFetchComparison.ts
│
├── components/                          one folder per component
│   ├── SearchInput/                     index.tsx + index.test.tsx
│   ├── ExampleChips/
│   ├── CompanyFacts/
│   ├── CompanyPicker/
│   ├── OwnerList/
│   ├── PathBreakdown/
│   ├── ThresholdSlider/
│   ├── FlagPanel/
│   ├── OwnershipDiagram/                supplementary React Flow view (US6)
│   ├── QueryProvider/                   the client boundary the root layout mounts
│   ├── states/                          Loading / Empty / NotFound / DatabaseError / FetchError
│   └── ui/                              shadcn primitives, lowercase names
│
├── hooks/                               shared client hooks, one per file
│   └── useDebounce.ts
│
├── lib/                                 everything that runs without a renderer
│   ├── neo4j.ts                         driver singleton + read()
│   ├── queries.ts                       EVERY Cypher string, Q1–Q8
│   ├── limits.ts                        each query's LIMIT, for the FR-009 disclosures
│   ├── types.ts                         domain types, hand-written
│   ├── mappers.ts                       driver record → domain type, the only place
│   ├── query.ts                         fetcher, FetchError, the 503-only retry policy
│   ├── errors.ts                        driver error → HTTP status
│   ├── request.ts                       param parsing shared by the route handlers
│   ├── rateLimit.ts                     per-IP request budget, in-process
│   ├── threshold.ts                     the 5–50% band and the 25% default
│   ├── format.ts                        percent formatting, one place
│   ├── flags.ts                         the flag panel's caps, keys, disclosure sentence
│   ├── graph.ts                         owner result → diagram nodes and edges
│   ├── graphLayout.ts                   deterministic dagre layering
│   ├── bidders.ts                       the four bidder ids
│   ├── icons.ts                         the twelve-icon lucide vocabulary
│   └── utils.ts                         cn()
│
├── scripts/
│   ├── seed.ts                          entry point, --reset flag
│   └── seed/
│       ├── core.ts                      ~60 hand-authored scenario nodes
│       ├── background.ts                ~3,000 generated filler companies
│       └── constraints.ts               constraint + index DDL
│
├── test/renderWithQuery.tsx             renders inside a QueryClientProvider
├── docs/                                the governing brief, drafts, screenshots
└── specs/001-beneficial-ownership-explorer/
                                         spec, plan, research, data model, contracts, tasks
```

Five rules this layout encodes. Each one is load-bearing.

**All Cypher lives in `lib/queries.ts`.** Not in a route handler, not in a
component, not in the seed's query paths. Its `LIMIT`s are mirrored in
`lib/limits.ts` so that a client component disclosing a truncated result can
read one number without pulling every Cypher string into the browser bundle.

**Route handlers stay thin.** Read params → `read()` → map → return, wrapped in
`errorResponse`. Past roughly twenty lines, logic has leaked out of `lib/`.

**`lib/mappers.ts` is the only module that touches a driver record.** Types
cross the `lib/` boundary; records do not.

**Each endpoint's query hook sits beside its handler, one hook per handler.**
`app/api/companies/[id]/owners/route.ts` is answered by `useFetchOwners.ts` in
that same folder and by nothing else. No component calls `useQuery` and no
component spells out a URL, so changing an endpoint's shape means opening two
files that are already next to each other. Only `route.ts` and `page.tsx` are
routable filenames, so a `useFetch*.ts` under `app/` is a plain module and never
becomes a URL.

**`hooks/` is for React, `lib/` is for logic.** A module belongs in `hooks/`
only if it calls a React hook and is therefore unusable outside a component.
Everything else stays in `lib/`, which is the half of the repo a Vitest run
reaches without a renderer.

Two more conventions are visible in the tree above.

**A component is a folder** holding `index.tsx` and `index.test.tsx`. That is
why `@/components/OwnerList` addresses it by name, never by a path containing
`index`.

**There are no barrel files.** An `index.ts` that exists only to re-export makes
"where does this come from" a two-hop question, in a codebase whose whole pitch
is that you can walk it line by line.

`CLAUDE.md` carries the full engineering contract: conventions, locked
decisions, the dependency allow/deny list, and what is still a stub. Read it
before changing anything structural.

## What is deliberately not here

No upload, no auth, no admin, no write path, no external API. The product is
read-only: `lib/neo4j.ts` exports `read()` and nothing else, and the seed keeps
its own `executeWrite` local to `scripts/`.

The ownership diagram is supplementary and never the primary view. It adds no
query, no endpoint and no request — both forms read the same fetched result — and
it can be deleted in full without breaking anything, which is checked rather than
asserted.

## Still outstanding

- **The screen recording.** Not yet captured.
