# Phase 1 Data Model — Beneficial Ownership Explorer

**Feature**: `001-beneficial-ownership-explorer`
**Date**: 2026-08-05
**Source**: `spec.md` Key Entities, `docs/wexa-ai-draft.md` §6–§7, research decisions R1–R3, R12.

Two layers are described here: the **graph schema** stored in CognoDB, and the **domain types**
that cross the `lib/` boundary into route handlers and components. `lib/mappers.ts` is the only
module allowed to see anything in between (Principle I).

---

## 1. Graph schema

### Node labels

| Label | Property | Type | Notes |
|---|---|---|---|
| `Company` | `id` | string | Unique. Stable across re-seeds (R11). |
| | `name` | string | Display form, mixed case. |
| | `nameLower` | string | `toLower(name)`, denormalised at seed time. **The only property Q7 searches**, backed by a `TEXT` index (R16). |
| | `jurisdiction` | string | Code, e.g. `"DE"`, `"KY"`. Joins to `Jurisdiction.code`. |
| | `incorporated` | int | Year. |
| | `status` | string | `"active"` \| `"dormant"`. Only `"dormant"` is flagged (Q6). |
| | `isBidder` | boolean | **Written on every company, `false` by default.** True for the four Metro Transit Authority bidders. Drives Q7 ordering. |
| `Person` | `id` | string | Unique. |
| | `name` | string | |
| | `nationality` | string | |
| `Jurisdiction` | `code` | string | Unique. |
| | `name` | string | Read by Q8 through `REGISTERED_IN` — the facts panel shows "KY — Cayman Islands", not a bare code. |
| | `isOffshore` | boolean | Written on every jurisdiction, `false` by default; true for the deep-chain SPV jurisdictions (KY, VG, SG). Read by Q8. |

### Relationship types

| Type | From → To | Property | Type | Notes |
|---|---|---|---|---|
| `OWNS` | `Person` \| `Company` → `Company` | `percent` | float | **0–1 fraction, never 0–100.** The unit multiplied along a chain. |
| | | `since` | int | Year. |
| `DIRECTOR_OF` | `Person` → `Company` | `role` | string | e.g. `"Director"`, `"Chair"`. |
| | | `since` | int | Year. |
| `REGISTERED_IN` | `Company` → `Jurisdiction` | — | — | Traversed by Q8 (R17). Every core-scenario company has one. |

### Invariants

- **`percent` is a fraction.** `0.8`, never `80`. Storing whole numbers makes `reduce` return
  `264000` instead of `0.264`. Conversion happens exactly once, in `lib/format.ts`.
- **`OWNS` targets only a `Company`.** A `Person` is therefore always the head of a chain and
  never an intermediate. Q1 still projects `labels(n)[0]` per element rather than inferring
  this positionally (R2) — the invariant belongs to the schema, not to the view layer.
- **`OWNS` may form a cycle.** One is planted deliberately. Termination comes from Cypher's
  relationship-isomorphism plus the `*1..6` bound (R10).
- **The sum of `percent` into one company is not constrained to 1.0.** Real registers are
  incomplete, and constraining it would forbid the sub-threshold aggregation scenario.
- **Optional properties do not exist.** `isBidder`, `isOffshore` and `nameLower` are written on
  every node of their label, never left absent to mean `false`. Neo4j orders nulls *first* under
  `DESC`, so one company seeded without `isBidder` sorts above all four bidders in Q7 — the
  headline requirement, failing silently, on the full dataset only (R16).

### Constraints and indexes — created before any seeding

```cypher
CREATE CONSTRAINT company_id IF NOT EXISTS
  FOR (c:Company) REQUIRE c.id IS UNIQUE;

CREATE CONSTRAINT person_id IF NOT EXISTS
  FOR (p:Person) REQUIRE p.id IS UNIQUE;

CREATE CONSTRAINT jurisdiction_code IF NOT EXISTS
  FOR (j:Jurisdiction) REQUIRE j.code IS UNIQUE;

CREATE INDEX company_name_lower IF NOT EXISTS
  FOR (c:Company) ON (c.nameLower);
```

> **Amended 2026-08-05 (R25).** The fourth statement was specified as `CREATE TEXT INDEX`, for
> the reason given below. **CognoDB rejects that syntax** — `syntax error at position 7: expected
> (, got IDENT ("TEXT")` — and offers only `CREATE INDEX` (RANGE) and `CREATE FULLTEXT INDEX`.
> `EXPLAIN` also returns no plan rows there, so index usage cannot be read off a plan and is
> evidenced by timing instead. The range index is created for the equality and prefix lookups it
> can serve, Q7's `CONTAINS` is accepted as a scan, and the cost is **measured**: ~740 ms for a
> two-character fragment over 3,022 companies including the round trip, inside SC-007's 3 s
> budget. Recorded in the README rather than left as an unstated compromise. `FULLTEXT` is the
> escape hatch if the dataset ever grows an order of magnitude.

`MERGE` without the uniqueness constraint is a full scan. On 256 MB that is felt on the first
seed run, not the hundredth.

**`TEXT`, not the default range index.** A range index serves `=` and `STARTS WITH`; it does
**not** serve `CONTAINS`, which is the only predicate Q7 uses. A range index on `c.name` would
be created, never used, and quietly leave the app's most-hit query as a full label scan — an
index that is dead code (Principle III) sitting on top of a performance defect (R16).

### Teardown (`seed:reset`)

```cypher
MATCH (n) WITH n LIMIT 1000 DETACH DELETE n RETURN count(*) AS deleted;
```

> **Amended 2026-08-05 (R25).** Specified as
> `MATCH (n) CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF 1000 ROWS`. **CognoDB rejects that
> syntax** — `expected a procedure name or '{' after CALL`. The batching moves into
> `scripts/seed.ts`, which runs the statement above in a loop until it deletes nothing. Same
> batch size, same guarantee, one round trip per batch, and still on an autocommit session.

Not a bare `MATCH (n) DETACH DELETE n`. Roughly 4,200 nodes and their relationships in one
transaction is a single write buffer on a 256 MB instance, and the failure arrives as an OOM
during the one command whose job is to get back to a clean state. Batched teardown must run on
an **autocommit** session (`session.run`), not inside `executeWrite` — `CALL … IN TRANSACTIONS`
cannot run within an explicit transaction.

---

## 2. Seed dataset

Two layers, one script, both idempotent (`MERGE`, nodes before relationships, `UNWIND`
batches of 500–1,000).

### Layer 1 — core scenario, `scripts/seed/core.ts`

Hand-written, roughly 60 nodes, reads like prose. Every FR-028 pattern lives here.

| # | Pattern | Entities | Expected arithmetic |
|---|---|---|---|
| 1 | Two paths to one person | Robert Chen → Meridian Asset Group → Pacific Holdings → **Cascadia**; Robert Chen → Northgate Equity → **Cascadia** | `0.8×0.6×0.55 = 0.264`, `0.45×0.30 = 0.135`, total `0.399` |
| 2 | Shared controller behind two bidders | Robert Chen → Meridian Asset Group → Ridgeline Capital → **Summit Ridge** | `0.8×0.7×0.52 = 0.2912`; meeting point **Meridian Asset Group** |
| 3 | Sub-threshold aggregation | Diane Okafor → Alder Trust / Kestrel Nominees / Foxglove Partners → **Harborline** | three paths at `0.09`, total `0.27`, largest `0.09 < 0.25` |
| 4 | Circular ownership | Orion Ventures → Vega Holdings → Lyra Capital → Orion Ventures | `0.40`, `0.35`, `0.30`; traversal must terminate |
| 5 | Deep offshore chain | person → KY → VG → SG SPVs → US operating company, 6 hops | proves depth is not hard-coded |
| 6 | Control without ownership | Marcus Webb `DIRECTOR_OF` Cascadia, Summit Ridge, Ridgeline Capital | appears in no owner list |
| 7 | Dormant shell shareholder | Kestrel Nominees Ltd, BVI, `status: "dormant"`, no directors | Q6 flag |
| 8 | Just under the line | one Harborline owner at `0.242` effective | appears only below a 25% threshold |
| 9 | Clean company | **Delta Civil Works** — two individuals at `0.60` / `0.40`, domestic, no intermediates | no flags, no indirect owner |

The four bidders: Cascadia Infrastructure LLC (DE), Harborline Construction Group Inc (WA),
Summit Ridge Builders LLC (NV), Delta Civil Works Inc (OR). All carry `isBidder: true`.

Their ids, display names and the one-line editorial hook each chip carries (FR-002) live in
**`lib/bidders.ts`**, and `scripts/seed/core.ts` imports that constant rather than restating the
four companies (R18). See §3a.

### Layer 2 — background, `scripts/seed/background.ts`

~3,000 companies and ~1,200 people, generated from word lists by a **seeded LCG** (R11).
Roughly 40% get one owner, 35% two or three, the rest none. Chains here stay one or two levels
deep and never touch a core-scenario node — mixing them would make the planted patterns
impossible to find, and the planted patterns are the demo.

Every generated company still gets `nameLower`, `isBidder: false` and a `REGISTERED_IN` edge.
The generator is the layer that produces 3,000 chances to omit a property, and Q7's ordering
breaks on the first one.

---

## 3. Domain types (`lib/types.ts`)

These are the shapes that cross out of `lib/`. They are reconciled here against the real Q1–Q8
projections; the current scaffold file is provisional and wrong in the two places noted.

**One concept, two words, on purpose.** The spec says **chain**; the code says **path**
(`OwnershipPath`, `paths`, `pathCount`, `largestSinglePath`, `PathBreakdown`). They are the same
thing: one route from a person to a company through zero or more intermediate holders. "Chain" is
the reader's word and is the only one that reaches the interface — a procurement officer is never
shown "path", and never "node", "edge" or "traversal" either. "Path" is the graph's word and stays
inside `lib/`, the queries and the type names, because that is what Cypher calls it and renaming
it there would put a translation layer between the query and its own result. The boundary is the
mapper. A component rendering the string "path", or a query variable called `chain`, has crossed
it in the wrong direction.

```ts
export type NodeKind = 'Person' | 'Company'

/** One element of an ownership chain, as projected by Q1. */
export interface PathNode {
  id: string
  name: string
  kind: NodeKind
}

/**
 * One route from an owner down to the target company.
 * Invariant: nodes.length === weights.length + 1.
 * weights[i] is the stake nodes[i] holds in nodes[i + 1].
 */
export interface OwnershipPath {
  nodes: PathNode[]
  /** Stakes in chain order, 0–1 fractions. */
  weights: number[]
  /** Product of weights, computed by Cypher's reduce(), 0–1. */
  effective: number
}

/** A beneficial owner, aggregated across every path that reaches the company. */
export interface BeneficialOwner {
  id: string
  name: string
  /** Sum of EVERY path's effective, computed by Cypher's sum(), 0–1. */
  effective: number
  /**
   * How many chains reach this owner. Counted before `paths` is capped, so it
   * is the figure the owner row displays — `paths.length` is not (R3).
   */
  pathCount: number
  /** Largest-first, capped at 20 by Q1. `pathCount > paths.length` means capped. */
  paths: OwnershipPath[]
}

/** Search hit (Q7). */
export interface CompanySummary {
  id: string
  name: string
  jurisdiction: string
  isBidder: boolean
}

export interface Director {
  name: string
  role: string
}

export interface Shareholder {
  name: string
  /** 0–1 fraction. */
  percent: number
  kind: NodeKind
}

/** Company detail (Q8). */
export interface Company {
  id: string
  name: string
  /** Code, e.g. "KY". */
  jurisdiction: string
  /** Full name from the Jurisdiction node, e.g. "Cayman Islands". Null when unregistered. */
  jurisdictionName: string | null
  isOffshore: boolean
  incorporated: number
  status: 'active' | 'dormant'
  isBidder: boolean
  directors: Director[]
  shareholders: Shareholder[]
}

export type FlagKind =
  | 'sub-threshold-aggregation'
  | 'circular-ownership'
  | 'dormant-shareholder'

/** Discriminated union — one flat array, one map, one switch (R12). */
export type Flag =
  | {
      kind: 'sub-threshold-aggregation'
      personId: string
      name: string
      /** 0–1. At or above the active threshold. */
      total: number
      /** 0–1. Below the active threshold. */
      largestSinglePath: number
    }
  | {
      kind: 'circular-ownership'
      /** Entity names in loop order, first repeated last. */
      cycle: string[]
      /** Same order, same length. `cycle[i]` is the name of `cycleIds[i]`. FR-023 links on
       *  the id, never the name — two companies can share a display name, not an id. */
      cycleIds: string[]
    }
  | {
      kind: 'dormant-shareholder'
      companyId: string
      name: string
      jurisdiction: string
      incorporated: number
    }

/** One shared controller in the compare view (Q2 + Q3). */
export interface SharedOwner {
  id: string
  name: string
  holdings: Array<{
    companyId: string
    companyName: string
    /** 0–1. */
    effective: number
  }>
  /** Q3. Null when no intermediate sits on paths to more than one target. */
  meetingPoint: { id: string; name: string; reach: number } | null
}

export interface ComparisonResult {
  sharedOwners: SharedOwner[]
}
```

### 3a. Bidder registry (`lib/bidders.ts`)

```ts
export interface Bidder {
  id: string
  name: string
  jurisdiction: string
  /** Editorial one-liner for the landing chip — what makes this company interesting. */
  hook: string
}

export const BIDDERS: readonly Bidder[] = [/* the four, in display order */]
```

Nothing in the query set answers "which companies are the bidders": Q7 needs a two-character
fragment and Q8 needs an id. The landing chips (FR-002) and the pre-selected compare picker
(FR-017) both need the set up front, and the chip labels are editorial copy that could never
have come from the graph anyway.

So the four bidders are a **committed constant**, and `scripts/seed/core.ts` imports it as the
source of truth for those four nodes rather than restating them. One definition, seed and UI
both downstream of it — Principle I. Adding a ninth query to fetch four ids that are fixed by
the scenario buys a round trip and a CognoDB verification pass for nothing.

### Changes from the scaffold stub

| Stub | Reconciled to | Why |
|---|---|---|
| `PathHop { kind, id, name, share }` | `PathNode` + a parallel `weights: number[]` | A path has *n+1* nodes and *n* stakes. The stub's 1:1 pairing cannot represent the terminal company. |
| `FlagKind = 'circular-ownership' \| 'shared-owner' \| 'opaque-chain'` | `'sub-threshold-aggregation' \| 'circular-ownership' \| 'dormant-shareholder'` | The stub names two flags the spec does not define and omits FR-020 and FR-022. |
| `Flag { kind, summary, subjects }` | Discriminated union with per-variant payloads | A pre-rendered `summary` string would put copy in `lib/`, and the panel needs the numbers (FR-020) not a sentence. |
| `Company { id, name, jurisdiction }` | Full Q8 projection incl. directors and shareholders | FR-025 requires all of it; the thin shape belongs to `CompanySummary`. |
| `ComparisonResult.sharedOwners: BeneficialOwner[]` | `SharedOwner[]` | Q2 returns per-company holdings, not paths. Reusing `BeneficialOwner` would force an empty `paths: []`. |
| `ComparisonResult.companies: CompanySummary[]` | **removed** | No query produces it. The compare page already holds its selection — from `BIDDERS` on first load, from the picker after — so the echo was a field with no source pretending to be one (R18). |

### Mapper contract (`lib/mappers.ts`)

One function per query, each a shape assertion over a `Record<string, unknown>`. Q1 and Q8 build
their nested maps **and** drop their empty `OPTIONAL MATCH` rows inside Cypher, so no mapper
filters, sorts, or computes — Principle IV holds with **no exception**, which is the point of
the Q8 rewrite in `contracts/cypher-queries.md` (R19). A mapper that grows a `.filter()` is the
signal that a query stopped doing its job.

`disableLosslessIntegers: true` means `incorporated`, `pathCount` and `reach` arrive as plain
numbers; a `{low, high}` appearing here means the driver flag was lost.

| Mapper | Query | Returns |
|---|---|---|
| `toBeneficialOwner` | Q1 | `BeneficialOwner` |
| `toSharedOwner` | Q2 (+ Q3 merged by the route) | `SharedOwner` |
| `toSubThresholdFlag` | Q4 | `Flag` |
| `toCircularFlag` | Q5 | `Flag` |
| `toDormantShareholderFlag` | Q6 | `Flag` |
| `toCompanySummary` | Q7 | `CompanySummary` |
| `toCompany` | Q8 | `Company` |

---

## 4. Entity → requirement traceability

| Spec entity | Graph representation | Requirements served |
|---|---|---|
| Company | `:Company` | FR-001, FR-025, FR-027, FR-028 |
| Person | `:Person` | FR-005, FR-010 |
| Jurisdiction | `:Jurisdiction` + `Company.jurisdiction` | FR-001, FR-022, FR-025 |
| Ownership stake | `:OWNS { percent, since }` | FR-006, FR-007, FR-025 |
| Directorship | `:DIRECTOR_OF { role, since }` | FR-025, Story 5 scenario 3 |
| Ownership chain | `OwnershipPath` from Q1's projection | FR-008, FR-009, SC-002 |
| Effective ownership | `BeneficialOwner.effective`, Cypher `sum()` | FR-005, FR-007, SC-003 |
