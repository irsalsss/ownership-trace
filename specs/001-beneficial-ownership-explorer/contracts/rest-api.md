# Contract — REST API

**Feature**: `001-beneficial-ownership-explorer`
**Consumer**: the app's own client components, through the query hooks in `api/` — one hook per
endpoint, and the only place a URL on this page is spelled out. No external consumer, no versioning.
**Source**: `docs/wexa-ai-draft.md` §9, research R1 / R3 / R5 / R6 / R7 / R17 / R18,
`lib/errors.ts` (already written).

Five route handlers under `app/api/`. Every one is read-only (FR-031). Every one reads params,
validates, calls `read()`, maps, returns — past roughly 20 lines, logic has leaked back into
`lib/` (Principle IV).

All shapes below reference the domain types in `data-model.md` §3.

---

## Common

### Threshold parameter

A **0–1 fraction**, never a percentage. Default `0.25`. Rejected with `400` when it is not a
finite number in `[0, 1]`. The UI slider's 5%–50% range (FR-012) is a *client* constraint; the
API accepts the full `[0, 1]` so the contract has one rule instead of two.

### Error body

Every non-2xx response is `ApiErrorBody` from `lib/errors.ts`:

```json
{ "error": "BAD_REQUEST" | "NOT_FOUND" | "DB_UNAVAILABLE" | "INTERNAL", "message": "…" }
```

| Code | Status | Client renders |
|---|---|---|
| `BAD_REQUEST` | 400 | Never surfaced — a valid UI cannot produce one |
| `NOT_FOUND` | 404 | Not-found state, plus nearest matches from Q7 (R7). The fragment is derived from the id by the helper in `lib/format.ts`: strip a leading `c-` / `p-`, take the longest `-`-separated segment, and skip the search when it is shorter than two characters. |
| `DB_UNAVAILABLE` | 503 | Database-unreachable state, with retry (R9) |
| `INTERNAL` | 500 | Same visual state as 503, no retry |

`message` is always human copy. It never carries a stack trace, a connection string, a
credential, or a raw driver code (FR-030). `lib/errors.ts` already enforces this: `INTERNAL`
logs the original server-side and returns a fixed `"Unexpected error."`.

### Retry policy (client)

Only `503` is retried, at 2 s / 4 s / 8 s, three attempts maximum (R9). The demo instance can
pause when idle, so this path is normal operation, not an outage.

### Result caps

Every endpoint is capped (R3). A client decides the cap was hit with `rows.length === CAP` and
says so — "showing the first 50", never "50 of many", because that test cannot tell a result of
exactly 50 from a truncated one. Silence is the thing FR-009 forbids; a mildly over-cautious
footnote is not.

### Bidders

`BIDDERS` in `lib/bidders.ts` is the source for the landing chips and the compare picker's
initial selection (R18). No endpoint lists them — the set is fixed by the scenario and the chip
copy is editorial.

---

## `GET /api/companies`

Company search. Query **Q7**.

| Param | Type | Required | Notes |
|---|---|---|---|
| `q` | string | yes | Trimmed. Fewer than 2 characters returns `[]` without touching the database (FR-001). |

**200** → `CompanySummary[]`, bidders first then name ascending, at most 20 rows.

```json
[
  { "id": "c-cascadia", "name": "Cascadia Infrastructure LLC", "jurisdiction": "DE", "isBidder": true }
]
```

An empty array is a valid result, not a 404. The client renders the empty state ("no company
matched, try a shorter fragment") with the example chips still reachable.

---

## `GET /api/companies/{id}`

Company detail: facts, directors, direct shareholders. Query **Q8**.

`params` is a Promise and must be awaited (Principle VI).

**200** → `Company`.

```json
{
  "id": "c-cascadia",
  "name": "Cascadia Infrastructure LLC",
  "jurisdiction": "DE",
  "jurisdictionName": "Delaware, United States",
  "isOffshore": false,
  "incorporated": 2016,
  "status": "active",
  "isBidder": true,
  "directors": [{ "name": "Marcus Webb", "role": "Director" }],
  "shareholders": [
    { "name": "Pacific Holdings LLC", "percent": 0.55, "kind": "Company" },
    { "name": "Northgate Equity Partners", "percent": 0.3, "kind": "Company" }
  ]
}
```

**404** when no company carries that id.

---

## `GET /api/companies/{id}/owners`

Beneficial owners, aggregated across every path. Query **Q1**. The hottest endpoint — the
threshold slider refetches on every change.

| Param | Type | Default | Notes |
|---|---|---|---|
| `threshold` | number | `0.25` | 0–1 fraction. Applied **after** summing across paths (Principle V). |

**200** → `BeneficialOwner[]`, `effective` descending, at most 50 rows and at most 20 chains per
row.

```json
[
  {
    "id": "p-robert-chen",
    "name": "Robert Chen",
    "effective": 0.399,
    "pathCount": 2,
    "paths": [
      {
        "nodes": [
          { "id": "p-robert-chen", "name": "Robert Chen", "kind": "Person" },
          { "id": "c-meridian", "name": "Meridian Asset Group", "kind": "Company" },
          { "id": "c-pacific", "name": "Pacific Holdings LLC", "kind": "Company" },
          { "id": "c-cascadia", "name": "Cascadia Infrastructure LLC", "kind": "Company" }
        ],
        "weights": [0.8, 0.6, 0.55],
        "effective": 0.264
      },
      {
        "nodes": [
          { "id": "p-robert-chen", "name": "Robert Chen", "kind": "Person" },
          { "id": "c-northgate", "name": "Northgate Equity Partners", "kind": "Company" },
          { "id": "c-cascadia", "name": "Cascadia Infrastructure LLC", "kind": "Company" }
        ],
        "weights": [0.45, 0.3],
        "effective": 0.135
      }
    ]
  }
]
```

Invariants the client may rely on:

- `nodes.length === weights.length + 1`; `weights[i]` is the stake `nodes[i]` holds in
  `nodes[i + 1]`.
- `effective` on the owner is the sum over **every** chain, computed by Cypher. It equals the
  sum of `paths[].effective` only while `pathCount === paths.length` (FR-007, SC-003). Neither
  is ever recomputed in TypeScript (Principle IV).
- `pathCount` is the "reached by N chains" figure the owner row displays (Story 1 scenario 2).
  **Not `paths.length`** — `paths` is capped at 20 largest-first, so the two diverge exactly
  when the number matters most.
- Every value is a 0–1 fraction. A `0.25` reaching a component as `25` is a bug.

An empty array means no owner clears the threshold — the client renders the empty state naming
the current threshold and offering a lower one (FR-029), not a 404. A 404 is reserved for a
company id that does not exist.

**"New at this threshold"** is not a field. The client computes it as a set difference against
this same endpoint at `threshold=0.25` (R4).

---

## `GET /api/companies/{id}/flags`

Red flags. Queries **Q4 + Q5 + Q6**, merged into one flat array so the panel maps once.

| Param | Type | Default |
|---|---|---|
| `threshold` | number | `0.25` |

**200** → `Flag[]`, at most 35 rows (20 + 5 + 10).

```json
[
  {
    "kind": "sub-threshold-aggregation",
    "personId": "p-diane-okafor",
    "name": "Diane Okafor",
    "total": 0.27,
    "largestSinglePath": 0.09
  },
  {
    "kind": "circular-ownership",
    "cycle": ["Orion Ventures", "Vega Holdings", "Lyra Capital", "Orion Ventures"],
    "cycleIds": ["c-orion", "c-vega", "c-lyra", "c-orion"]
  },
  {
    "kind": "dormant-shareholder",
    "companyId": "c-kestrel",
    "name": "Kestrel Nominees Ltd",
    "jurisdiction": "VG",
    "incorporated": 2021
  }
]
```

`[]` is a definite result — the clean bidder must produce it (SC-006). The panel says "no flags
found" rather than rendering an empty box (Story 4 scenario 4).

Only Q5 ignores `threshold`; a cycle is structural, not proportional.

Every variant carries a link target, because FR-023 requires each flag to lead the user to what
it concerns: `personId`, `companyId`, and for the loop `cycleIds` — positionally aligned with
`cycle`, so the panel renders the name at index `i` and links the id at index `i`. The loop
repeats its first entity last, so `cycle` and `cycleIds` both do.

---

## `POST /api/compare`

Shared control across the selected companies. Queries **Q2**, then **Q3** once per shared owner.

POST rather than GET because the input is a list.

**Request**

```json
{ "companyIds": ["c-cascadia", "c-harborline", "c-summit-ridge", "c-delta"], "threshold": 0.25 }
```

| Field | Type | Required | Rule |
|---|---|---|---|
| `companyIds` | string[] | yes | **Deduplicated first**, then 2 to 4 distinct entries (FR-016). Fewer or more → `400`. |
| `threshold` | number | no | Default `0.25`. |

Deduplication is a correctness rule, not hygiene. Q2 begins `UNWIND $companyIds AS cid`, so a
repeated id produces two `holdings` rows for one company, clears Q2's `size(holdings) >= 2`, and
reports a company as sharing control with itself — a false positive in the view whose entire
output is a claim that two companies are connected.

**200** → `ComparisonResult`, at most 10 shared owners.

```json
{
  "sharedOwners": [
    {
      "id": "p-robert-chen",
      "name": "Robert Chen",
      "holdings": [
        { "companyId": "c-cascadia", "companyName": "Cascadia Infrastructure LLC", "effective": 0.399 },
        { "companyId": "c-summit-ridge", "companyName": "Summit Ridge Builders LLC", "effective": 0.2912 }
      ],
      "meetingPoint": { "id": "c-meridian", "name": "Meridian Asset Group", "reach": 2 }
    }
  ]
}
```

`sharedOwners: []` is the "nothing in common" result (FR-019) and is rendered as a definite
finding, not an error or a blank screen. `meetingPoint` is `null` when no intermediate sits on
paths to more than one selected company; its `id` is what makes the flag lead to its subject
(FR-023).

**There is no `companies` echo.** R1 renumbered Q3 from `Q3_COMPARE_FACTS` to `Q3_MEETING_POINT`
and removed the query that used to fill it, so the field was promising data no query produced.
The compare page already holds the selection it is rendering — `BIDDERS` on first load, the
picker afterwards (R18) — and `holdings[].companyName` names the companies inside each result.

Ids that match no company are not an error: they simply contribute no `holdings`. A selection of
two ids where one does not exist therefore returns `sharedOwners: []`, which is the correct
answer to the question asked.

---

## Route → query binding

| Route | Method | Queries | Result cap | Disclosed to the user |
|---|---|---|---|---|
| `/api/companies` | GET | Q7 | 20 | yes, when hit |
| `/api/companies/{id}` | GET | Q8 | 1 | no — single record by unique id |
| `/api/companies/{id}/owners` | GET | Q1 | 50 owners, 20 chains each | yes, both — rows via `length === 50`, chains via `pathCount > paths.length` |
| `/api/companies/{id}/flags` | GET | Q4, Q5, Q6 | 20 / 5 / 10 | yes, when hit |
| `/api/compare` | POST | Q2, then Q3 per owner | 10 / 5 | yes, when hit |

Caps are disclosed rather than silent, so a truncated list is never read as a complete one
(FR-009).

---

## Deviations from the scaffold stubs, to be applied

| Stub | Contract | Reason |
|---|---|---|
| `MAX_COMPANIES = 5` | `4` | FR-016 says two to four. |
| body key `ids` | `companyIds` | `draft.md` §9. |
| no deduplication | dedupe before the 2–4 check | A repeated id makes Q2 report a company as sharing control with itself (R5). |
| `read(Q…, { id })` | `read(Q…, { companyId })` | R1 — Cypher param names stay identical to `draft.md` §8 so the README and the repo match character for character. |
| flags call `Q4_CIRCULAR / Q5_SHARED_OWNER / Q6_OPAQUE` | `Q4_SUB_THRESHOLD_AGGREGATION / Q5_CIRCULAR_OWNERSHIP / Q6_DORMANT_SHAREHOLDER` | R1 — the stub numbering does not match `draft.md` §8. |
