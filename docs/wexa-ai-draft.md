# Build Brief — Beneficial Ownership Explorer

**For:** Wexa AI take-home assignment (48 hours)
**Deliverable:** GitHub repo + hosted demo + screen recording
**Database:** CognoDB Cloud (openCypher over Bolt)

---

## 0. How to use this document

This is the full specification. Build exactly what is described here. Where a
decision is left open it says so explicitly.

Two rules that override everything else:

1. **Do not add features that are not in this document.** Scope creep is the
   main failure mode for a 48-hour assignment. Section 14 lists what is
   explicitly out of scope.
2. **When time is short, cut from the bottom of section 16, never from the
   top.** The build order is ranked by what the assignment actually grades.

---

## 1. Context

Wexa AI is a San Francisco company. The assignment asks for a working
application backed by a graph database, with the use case entirely up to the
candidate. The brief states that judgment in *choosing* a problem where a graph
database genuinely earns its place is part of the evaluation.

What the assignment grades, in the order it emphasises them:

- A thoughtful graph data model, documented with a diagram in the README
- Realistic seed data loaded by a script in the repo
- Cypher queries including at least one multi-hop traversal and at least one
  query a relational database would find awkward
- Parameterised queries only, no string-concatenated Cypher
- A functional web app a **non-technical person** could use
- Clean, intentional UI and UX with loading, empty and error states.
  Design effort is explicitly graded.
- Config from environment variables, graceful handling of an unreachable
  database, code the candidate can walk through line by line

---

## 2. The product

**Name:** Ownership Trace

**One-line pitch:** Find out who really controls a company, and whether two
companies bidding on the same contract share a hidden owner.

**The framing scenario.** A city transit authority is awarding an
infrastructure contract. Four companies have bid. On paper they are unrelated:
different names, different addresses, different directors. The question the
tool answers is:

> Are any two of these bidders actually controlled by the same person?

This framing matters. It is why the app exists, it is what makes it legible to
a non-technical user, and it is what makes the "why a graph database" argument
write itself. Keep this scenario visible in the UI copy.

**The core metric: effective ownership.**

If Robert Chen owns 80% of Meridian, Meridian owns 60% of Pacific Holdings, and
Pacific Holdings owns 55% of Cascadia, then Chen's effective ownership of
Cascadia is `0.80 × 0.60 × 0.55 = 26.4%`.

If the same person reaches the same company through more than one chain, the
percentages from each chain are **summed**.

**The 25% threshold** is the default. It is not arbitrary: FATF, the EU
AML directives, and the UK PSC register all use 25% as the reporting
threshold for beneficial ownership. Mention this in the README.

---

## 3. "Why a graph database?" — for the README

The README must contain this section. Draft it around these three points.

**1. The chain length is not known in advance.** Ownership can run through one
holding company or six. A relational schema would need a recursive CTE, and the
query has to carry a running product through the recursion.

**2. The value is computed along the path, not at the endpoints.** This is the
strongest argument. Multiplying edge weights across a path of unknown length is
what `reduce(acc = 1.0, r IN relationships(path) | acc * r.percent)` does in one
line. There is no clean SQL equivalent.

**3. Multiple paths to the same owner must be aggregated.** A person reaching a
company through three separate 9% chains controls 27% of it, over the
threshold, while no single chain is reportable. Detecting this requires
enumerating *all* paths and then grouping, which is exactly what Cypher's
`MATCH path = ...` plus `WITH ... sum()` gives for free.

Include a short worked SQL-versus-Cypher comparison for point 2. It is the most
convincing thing in the README.

**Also state the data provenance honestly.** Use wording close to this:

> Ownership data in this demo is synthetic. This is a deliberate choice rather
> than a shortcut. Open registers such as the UK PSC register record ownership
> only in bands (25–50%, 50–75%, 75–100%) and do not record holdings below 25%
> at all. The most interesting pattern in beneficial ownership analysis — several
> sub-threshold paths aggregating past the threshold — is therefore absent from
> every open dataset. Synthetic data lets that pattern be demonstrated under
> controlled conditions. Company and individual names are fictional.

---

## 4. Tech stack

- **Next.js 15** (App Router) + **TypeScript**
- **Tailwind CSS**
- **neo4j-driver** (official driver, speaks Bolt to CognoDB)
- **Vercel** for hosting
- Seed script run locally with `tsx`

No ORM. No auth. No state management library. `fetch` plus React state is
enough for this app.

---

## 5. CognoDB setup and constraints

Connection details come from the CognoDB console:

- URI form: `bolt+s://<instance-id>.databases.cognodb.com`
- Username: `cognodb`
- Password: shown exactly once at instance creation

**Correction to the brief.** `docs/wexa-ai.pdf` §3 gives the URI form as
`bolt+s://<instance-id>.databases.cognodb.cloud`, and earlier revisions of this
document transcribed that `.cloud` verbatim. It is wrong. Checked 2026-08-05
against the provisioned instance: `cognodb.cloud` is NXDOMAIN at the apex, so
neither `databases.cognodb.cloud` nor any instance under it can resolve, while
`<instance-id>.databases.cognodb.com` resolves and completes a Bolt handshake
negotiating protocol 5.4. `console.cognodb.com` is the web console and is a
separate host from the database. Take the URI from the console verbatim.

**Free tier (c0) limits: 0.5 vCPU burstable, 256 MB RAM, 1 GB disk, up to 200
connections.** These are tight. They drive three hard rules:

1. **Never write an unbounded variable-length pattern.** Always `*1..6`,
   never `*`. Always add `LIMIT`.
2. **Keep the dataset small.** Target roughly 3,000 companies and 1,200 people.
   Do not generate hundreds of thousands of nodes.
3. **Small connection pool.** See section 12.

**Assume no APOC and no GDS.** Every query in this document uses only core
openCypher. Do not introduce anything that depends on a plugin.

### Verify first, before writing any application code

Run this in the CognoDB console as the very first task. If any of it fails, stop
and report back before building anything else.

```cypher
CREATE (a:Probe {id: 'a'})-[:OWNS {percent: 0.5}]->(b:Probe {id: 'b'})
CREATE (b)-[:OWNS {percent: 0.4}]->(c:Probe {id: 'c'});

MATCH path = (a:Probe {id: 'a'})-[:OWNS*1..3]->(c:Probe {id: 'c'})
RETURN [n IN nodes(path) | n.id] AS nodes,
       reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS product;

MATCH (p:Probe) DETACH DELETE p;
```

Expected: one row, `nodes = ['a','b','c']`, `product = 0.2`.

This confirms variable-length paths, `nodes()`, `relationships()`, and `reduce()`
all work. Everything else in this brief depends on them.

---

## 6. Data model

### Node labels

| Label | Properties |
|---|---|
| `Company` | `id` (string, unique), `name`, `jurisdiction` (e.g. `"DE"`, `"KY"`), `incorporated` (int year), `status` (`"active"` \| `"dormant"`), `isBidder` (boolean) |
| `Person` | `id` (string, unique), `name`, `nationality` |
| `Jurisdiction` | `code` (string, unique), `name`, `isOffshore` (boolean) |

### Relationship types

| Type | From → To | Properties |
|---|---|---|
| `OWNS` | `Person` \| `Company` → `Company` | `percent` (float, **0–1 fraction**), `since` (int year) |
| `DIRECTOR_OF` | `Person` → `Company` | `role` (string), `since` (int year) |
| `REGISTERED_IN` | `Company` → `Jurisdiction` | — |

### Constraints and indexes — create these before seeding

```cypher
CREATE CONSTRAINT company_id IF NOT EXISTS
  FOR (c:Company) REQUIRE c.id IS UNIQUE;

CREATE CONSTRAINT person_id IF NOT EXISTS
  FOR (p:Person) REQUIRE p.id IS UNIQUE;

CREATE CONSTRAINT jurisdiction_code IF NOT EXISTS
  FOR (j:Jurisdiction) REQUIRE j.code IS UNIQUE;

CREATE INDEX company_name IF NOT EXISTS
  FOR (c:Company) ON (c.name);
```

`MERGE` without an index is a full scan. On a 256 MB instance that is felt
immediately.

### Modelling notes

- **`percent` is stored as a fraction.** `0.8`, never `80`. Storing whole
  numbers makes `reduce` return `264000` instead of `0.264`. Multiply by 100
  only at render time.
- `OWNS` deliberately starts from either a `Person` or a `Company`. This is what
  makes chains traversable without special-casing.
- `DIRECTOR_OF` exists to model control without ownership. One seeded person is
  a director of three companies while owning shares in none.

---

## 7. Seed data specification

Two layers, both produced by `scripts/seed.ts`.

### Layer 1 — the core scenario (~60 nodes, hand-written)

This is the part that gets demonstrated. Every node here exists for a reason.

**The four bidders on the Metro Transit Authority contract:**

| Company | Jurisdiction | Role in the story |
|---|---|---|
| Cascadia Infrastructure LLC | DE | Hidden owner, two paths |
| Harborline Construction Group Inc | WA | Sub-threshold aggregation |
| Summit Ridge Builders LLC | NV | Shares hidden owner with Cascadia |
| Delta Civil Works Inc | OR | **Clean. Negative control.** |

**Planted pattern 1 — two paths to the same person (Cascadia)**

```
Robert Chen ──80%──> Meridian Asset Group ──60%──> Pacific Holdings LLC ──55%──> Cascadia   = 26.4%
Robert Chen ──45%──> Northgate Equity Partners ──30%──> Cascadia                            = 13.5%
                                                                            effective total = 39.9%
```

**Planted pattern 2 — the same owner behind two bidders**

```
Robert Chen ──80%──> Meridian Asset Group ──70%──> Ridgeline Capital LLC ──52%──> Summit Ridge = 29.1%
```

Meeting point is Meridian Asset Group. This is the finding the compare view
exists to surface.

**Planted pattern 3 — sub-threshold aggregation (Harborline)**

```
Diane Okafor ──30%──> Alder Trust Holdings   ──30%──> Harborline = 9.0%
Diane Okafor ──25%──> Kestrel Nominees Ltd   ──36%──> Harborline = 9.0%
Diane Okafor ──45%──> Foxglove Partners LP   ──20%──> Harborline = 9.0%
                                             effective total     = 27.0%
```

Every individual path is below 25%. The total is above it. This is the single
best demonstration in the app — make sure a UI path leads to it.

**Planted pattern 4 — circular ownership**

```
Orion Ventures ──40%──> Vega Holdings ──35%──> Lyra Capital ──30%──> Orion Ventures
```

Traversal must terminate. Cypher does not repeat the same relationship within
one path, and the `*1..6` bound backs it up. Say so in the README; a reviewer
will check.

**Planted pattern 5 — deep offshore chain (6 layers)**

A chain from a person through Cayman, BVI and Singapore SPVs down to a US
operating company. Exists to prove depth is not hard-coded.

**Planted pattern 6 — control without ownership**

`Marcus Webb` is `DIRECTOR_OF` Cascadia, Summit Ridge and Ridgeline Capital,
and owns shares in none of them.

**Planted pattern 7 — dormant shell shareholder**

`Kestrel Nominees Ltd` (BVI), `status: "dormant"`, incorporated the year before
the contract, no directors.

**Planted pattern 8 — sitting just under the threshold**

One owner of Harborline at exactly 24.2% effective. Reveals itself when the
threshold slider drops below 25%.

**Planted pattern 9 — the clean company**

Delta Civil Works: two named individuals at 60/40, both domestic, no
intermediate entities, no flags. **This one matters.** If everything in the demo
looks suspicious, the tool is not credible.

### Layer 2 — background (~3,000 companies, ~1,200 people, generated)

Plausible but unconnected to the core scenario. Purpose: make search feel real.
A database with only 40 companies reads as a toy.

Generate names by combining word lists, e.g.
`[Cascade|Harbor|Summit|Granite|Alder|Vireo|...] + [Holdings|Partners|Capital|
Industries|Logistics|...] + [LLC|Inc|Corp|LP]`. Give roughly 40% of them a
single owner, 35% two or three owners, and leave the rest with none. Keep chains
in this layer shallow, one or two levels.

### Seeding mechanics

- Idempotent: `MERGE`, not `CREATE`. Re-running must not duplicate.
- Two passes: **all nodes first, then all relationships.**
- Batch with `UNWIND`, 500–1,000 rows per statement. Never one query per row.
- Log progress. The whole run should finish in well under a minute.
- Support `--reset` to wipe and reseed.

```cypher
UNWIND $rows AS row
MERGE (c:Company {id: row.id})
SET c.name = row.name,
    c.jurisdiction = row.jurisdiction,
    c.incorporated = row.incorporated,
    c.status = row.status,
    c.isBidder = row.isBidder
```

---

## 8. Cypher queries

Keep all of these in `lib/queries.ts` as exported constants. Every one is
parameterised. **No string interpolation into Cypher, anywhere.**

### Q1 — Beneficial owners of a company

The centrepiece. Multi-hop, path arithmetic, cross-path aggregation.

```cypher
MATCH path = (o:Person)-[:OWNS*1..6]->(:Company {id: $companyId})
WITH o,
     path,
     reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS pathPercent
WITH o,
     sum(pathPercent) AS effective,
     collect({
       percent: pathPercent,
       nodes:   [n IN nodes(path)         | n.name],
       weights: [r IN relationships(path) | r.percent]
     }) AS paths
WHERE effective >= $threshold
RETURN o.id AS id, o.name AS name, effective, paths
ORDER BY effective DESC
LIMIT 50
```

Three things to understand before modifying it:

- `relationships(path)` returns the edges in order, so `reduce` multiplies the
  chain.
- In the second `WITH`, `o` is not an aggregate, so it becomes the grouping key.
  Two rows for the same person collapse into one.
- `WHERE effective >= $threshold` filters **after** summing. Filtering before
  would hide exactly the pattern the app is built to find.

The query projects paths into plain maps and arrays rather than returning the
raw `path`. A raw path serialises into driver-specific `Node` and
`Relationship` objects that are awkward to send to the client.

`nodes` is always one element longer than `weights`. `weights[i-1]` is the stake
`nodes[i-1]` holds in `nodes[i]`.

### Q2 — Shared owners across several companies

The compare view. This is the "awkward in SQL" showcase.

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
ORDER BY size(holdings) DESC
LIMIT 20
```

### Q3 — Meeting point between two companies

Which intermediate entity sits on the paths to more than one target.

```cypher
MATCH path = (o:Person {id: $personId})-[:OWNS*1..6]->(c:Company)
WHERE c.id IN $companyIds
UNWIND nodes(path) AS n
WITH n, c
WHERE n:Company AND NOT n.id IN $companyIds
WITH n, count(DISTINCT c) AS reach
WHERE reach >= 2
RETURN n.name AS name, reach
ORDER BY reach DESC
LIMIT 5
```

### Q4 — Sub-threshold aggregation flag

Owners whose every individual path is below the threshold but whose total is
above it. The most interesting red flag in the app.

```cypher
MATCH path = (o:Person)-[:OWNS*1..6]->(:Company {id: $companyId})
WITH o, reduce(acc = 1.0, r IN relationships(path) | acc * r.percent) AS p
WITH o, sum(p) AS total, max(p) AS largestSinglePath
WHERE total >= $threshold AND largestSinglePath < $threshold
RETURN o.name AS name, total, largestSinglePath
ORDER BY total DESC
```

### Q5 — Circular ownership flag

```cypher
MATCH path = (c:Company {id: $companyId})-[:OWNS*2..6]->(c)
RETURN [n IN nodes(path) | n.name] AS cycle
LIMIT 5
```

### Q6 — Dormant shell shareholder flag

```cypher
MATCH (:Company {id: $companyId})<-[:OWNS]-(s:Company {status: 'dormant'})
RETURN s.name AS name, s.jurisdiction AS jurisdiction, s.incorporated AS incorporated
```

### Q7 — Company search

```cypher
MATCH (c:Company)
WHERE toLower(c.name) CONTAINS toLower($q)
RETURN c.id AS id, c.name AS name, c.jurisdiction AS jurisdiction, c.isBidder AS isBidder
ORDER BY c.isBidder DESC, c.name
LIMIT 20
```

### Q8 — Company detail

```cypher
MATCH (c:Company {id: $companyId})
OPTIONAL MATCH (c)<-[d:DIRECTOR_OF]-(dp:Person)
OPTIONAL MATCH (c)<-[o:OWNS]-(sh)
RETURN c.id AS id,
       c.name AS name,
       c.jurisdiction AS jurisdiction,
       c.incorporated AS incorporated,
       c.status AS status,
       collect(DISTINCT {name: dp.name, role: d.role}) AS directors,
       collect(DISTINCT {name: sh.name, percent: o.percent, kind: labels(sh)[0]}) AS shareholders
```

---

## 9. API surface

All routes live under `app/api/`. Each returns JSON and handles database
failures per section 12.

| Route | Method | Params | Returns |
|---|---|---|---|
| `/api/companies` | GET | `q` | Q7 results |
| `/api/companies/[id]` | GET | — | Q8 result |
| `/api/companies/[id]/owners` | GET | `threshold` (default `0.25`) | Q1 results |
| `/api/companies/[id]/flags` | GET | `threshold` | Q4, Q5, Q6 combined |
| `/api/compare` | POST | `{ companyIds: string[], threshold: number }` | Q2 results, plus Q3 per shared owner |

Route handlers stay thin: read params, run the query, return rows. No business
logic. The arithmetic already happened in the database.

---

## 10. UI specification

Three routes. Nothing more.

### `/` — Landing

- One-sentence explanation of what the tool does
- One large search input
- **Four example company chips below the input**, one per bidder

The chips are not decoration. A reviewer opening the demo at 11pm has no idea
what to type. Without chips they close the tab. Label them so the interesting
one is obvious, e.g. "Cascadia Infrastructure LLC — 2 hidden paths".

Also add a single line naming the scenario: the Metro Transit Authority
contract and its four bidders.

### `/company/[id]` — Company detail

Order on the page matters. **Answer first, evidence second.**

1. **Beneficial owners panel, at the top.** Headline count, then the ranked
   list: name, effective percentage, number of paths.
2. **Threshold slider** directly above that list. Range 5%–50%, default 25%.
   Changing it refetches. Owners newly appearing at a lower threshold get a
   "new at this threshold" badge.
3. **Expandable path breakdown.** Clicking an owner reveals every path, rendered
   as an indented chain with the running multiplication shown:

   ```
   Path 1
   Robert Chen
     └ 80%  Meridian Asset Group
         └ 60%  Pacific Holdings LLC
             └ 55%  Cascadia Infrastructure LLC
     0.80 × 0.60 × 0.55 = 26.4%
   ```

   This is the single most important element in the app. A non-technical user
   must be able to follow the arithmetic. Do not replace it with a graph
   visualisation.
4. **Red flags panel.** Cards from Q4, Q5, Q6. Each links to the relevant owner
   or entity.
5. **Company facts.** Jurisdiction, incorporation year, status, directors,
   direct shareholders. Last, because it is the least interesting.

### `/compare` — Compare bidders

- Multi-select of 2–4 companies, pre-populated with the four bidders
- Result: for each shared owner, their name, which companies they control, the
  effective percentage in each, and the meeting-point entity
- If nothing is shared, say so plainly. That is a valid and reassuring result.

### Required states

Every data view needs all four:

- **Loading:** skeletons shaped like the eventual result, not a spinner.
- **Empty:** "No beneficial owners above 25%." Then a way forward:
  "Try lowering the threshold to 10%." An empty state offers an action.
- **Not found:** suggest the nearest matching names.
- **Database unreachable:** plain explanation and a retry button. Never a
  stack trace.

---

## 11. Design direction

The brief grades design explicitly, so this is not filler.

**Subject vernacular.** This is a tool for reading corporate registries. Its
world is filing numbers, incorporation dates, jurisdiction codes, disclosure
thresholds. Lean into that: precise, institutional, quiet. Not a dashboard, not
a fintech landing page.

**Palette.** Cool neutrals as the base — paper white through to a slate ink for
text. One institutional accent (a desaturated blue-green works) for interactive
elements. One warning signal (amber) reserved *exclusively* for red flags, so
its appearance always means something. Do not use a warm cream background with a
serif display and a terracotta accent; that combination currently reads as a
generated default.

**Type.** Two families. A tight grotesque for interface and headings. A
monospace for all data: identifiers, jurisdiction codes, percentages, and the
multiplication chains. The mono is doing real work here — it aligns the digits
in the path breakdown and signals "this is a value from the register", not
decoration.

**Signature element.** The path breakdown rendered as a ledger tape: the chain
indented step by step, then a rule, then the product. Everything else on the
page stays quiet so this reads as the centre of the product. Spend the design
budget here.

**Restraint.** No gradients, no glow, no animated background. One
transition worth having: the owner list re-sorting when the threshold slider
moves. Respect `prefers-reduced-motion`.

**Copy.** Sentence case throughout. Active voice. Name things the way a user
would: "Who controls this company", not "Traverse ownership graph". Errors
explain what happened and what to do next; they do not apologise.

Quality floor, unannounced: responsive to mobile, visible keyboard focus,
accessible contrast.

---

## 12. Engineering requirements

### Driver singleton

Serverless functions will otherwise open a new pool per invocation and exhaust
the 200-connection limit.

```ts
// lib/neo4j.ts
import neo4j, { type Driver } from 'neo4j-driver'

let driver: Driver | undefined

export function getDriver(): Driver {
  if (!driver) {
    driver = neo4j.driver(
      process.env.COGNODB_URI!,
      neo4j.auth.basic(process.env.COGNODB_USER!, process.env.COGNODB_PASSWORD!),
      {
        maxConnectionPoolSize: 10,
        disableLosslessIntegers: true,
        connectionAcquisitionTimeout: 10_000,
      }
    )
  }
  return driver
}
```

`disableLosslessIntegers: true` is not optional. Without it, integers come back
as `{low, high}` objects that break `JSON.stringify`.

### Session handling

Always `executeRead` (it retries), always close the session.

```ts
const session = getDriver().session()
try {
  const res = await session.executeRead(tx => tx.run(QUERY, params))
  return res.records.map(r => r.toObject())
} finally {
  await session.close()
}
```

### Environment variables

`COGNODB_URI`, `COGNODB_USER`, `COGNODB_PASSWORD`.

Commit `.env.example` with empty values. Add `.env*` to `.gitignore` except the
example. **Never commit a real password.** The README explains how to obtain
these from the CognoDB console.

### Error handling

Catch `ServiceUnavailable` and `SessionExpired` from the driver and map them to
a 503 with a clean message. Client-side, render the "database unreachable" state
with a retry.

The assignment says to keep the instance running until they respond. If the free
tier auto-pauses when idle, the first request after a pause may fail. Add
retry-with-backoff on the client and a loading message that acknowledges it.
Handling this well is a signal, not a patch.

### Numeric handling

Store fractions. Round **only at render time** with `.toFixed()`. Compare against
the threshold using the raw value; `0.8 * 0.6 * 0.55` is not exactly `0.264` in
IEEE 754 and rounding before comparing will produce wrong results at the
boundary.

### Project structure

```
app/
  page.tsx                     landing
  company/[id]/page.tsx        detail
  compare/page.tsx             compare
  api/…                        route handlers
components/
  OwnerList.tsx
  PathBreakdown.tsx            the signature element
  ThresholdSlider.tsx
  FlagPanel.tsx
  states/                      Loading, Empty, ErrorState
lib/
  neo4j.ts
  queries.ts                   all Cypher, exported constants
  types.ts
scripts/
  seed.ts
```

---

## 13. Deliverables checklist

- [ ] Public or access-granted GitHub repo
- [ ] **Hosted demo link** (mandatory)
- [ ] **Short screen recording** (mandatory)
- [ ] README containing:
  - [ ] Use case description
  - [ ] "Why a graph database?" section
  - [ ] Data model diagram (Mermaid is fine)
  - [ ] Setup instructions including how to create the CognoDB instance
  - [ ] The main queries, explained
  - [ ] UI screenshots
  - [ ] Data provenance note (section 3)
  - [ ] Note on the c0 limits and why traversals are bounded
- [ ] `.env.example`, no secrets committed
- [ ] Seed script runnable from a clean instance
- [ ] Email to `hr@wexa.ai`, subject `CognoDB Assignment 2 – <Your Name>`

---

## 14. Out of scope — do not build

- File upload of any kind. No CSV, no Excel, no PDF. The data is seeded.
- Authentication, user accounts, sessions
- An admin panel or any write path from the UI. The app is read-only.
- Anything depending on APOC or GDS, including weighted shortest path,
  PageRank, or community detection
- Real external API integration
- Docker, CI pipelines, test infrastructure beyond a couple of query tests
- A force-directed graph visualisation as the primary view. If the path
  breakdown, flags and compare view are all finished and time remains, a small
  supplementary graph is acceptable. Never before.

---

## 15. Non-negotiables

1. **Run the section 5 verification query before anything else.**
2. Percentages stored as fractions, never as 0–100 integers.
3. Every variable-length pattern bounded (`*1..6`) and every query has `LIMIT`.
4. Parameterised Cypher only. No template literals building query strings.
5. Constraints created before seeding.
6. Driver is a singleton with a small pool.
7. `disableLosslessIntegers: true`.
8. Threshold filtering happens after summing across paths, never before.
9. No secrets in the repo.
10. Every code path must be explainable line by line in a follow-up interview.

---

## 16. Build order

Cut from the bottom, never the top.

| # | Task | Est. |
|---|---|---|
| 1 | Verify CognoDB (section 5). Lock the schema. | 1h |
| 2 | Constraints + seed script, core scenario + background | 3h |
| 3 | `lib/neo4j.ts`, `lib/queries.ts`, Q1 and Q7 verified from a plain script | 2h |
| 4 | API routes for search, detail, owners | 1h |
| 5 | Landing page with search and example chips | 1h |
| 6 | Company page: owner list + **path breakdown** | 4h |
| 7 | Threshold slider | 1h |
| 8 | Compare view (Q2 + Q3) | 3h |
| 9 | Loading, empty, error states | 2h |
| 10 | Deploy to Vercel, env vars, verify live | 1h |
| 11 | README, data model diagram, screenshots | 2h |
| 12 | Screen recording | 1h |
| 13 | Red flags panel (Q4, Q5, Q6) | 2h |
| 14 | Director/control dimension in the UI | 1h |

Items 1–12 are the submission. Items 13–14 are upside.

If the schedule slips, the order to drop is: 14, then 13, then 7. Do not drop
6, 8, 10, 11 or 12 — those are either the product itself or explicitly
mandatory deliverables.
