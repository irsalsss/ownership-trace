<!--
Sync Impact Report
==================
Version change: 1.0.0 → 1.0.1
Bump rationale: PATCH. A factual correction, no principle added, removed or redefined. The
connection URI host stated under "Operational constraints" was .cloud, taken from the brief;
it is .com. No gate changes, so no downstream plan needs re-checking.

Prior entry — (template, unversioned) → 1.0.0
Bump rationale: initial ratification. Every placeholder replaced, document reconciled
against the source brief docs/wexa-ai.pdf. Nothing is downstream of this file yet, so the
diagram sub-principle under VII and the requirement-based dependency policy are folded into
the ratification rather than carried as an amendment — the log starts here.

Principles defined (all new, template placeholders had no prior content):
  [PRINCIPLE_1_NAME] → I. Single Source of Truth
  [PRINCIPLE_2_NAME] → II. Reusable Before Bespoke
  [PRINCIPLE_3_NAME] → III. No Dead Code, No Redundancy (NON-NEGOTIABLE)
  [PRINCIPLE_4_NAME] → IV. Thin Layers, Arithmetic In The Database
  [PRINCIPLE_5_NAME] → V. Query Discipline (NON-NEGOTIABLE)
  (added)            → VI. Framework Truth Comes From Local Docs
  (added)            → VII. Closed Scope, Complete States

Added sections:
  [SECTION_2_NAME] → "Stack, Data And Security Constraints"
  (added)          → "Source Brief Requirements"
  [SECTION_3_NAME] → "Development Workflow And Quality Gates"

Removed sections: none.

Corrections against docs/wexa-ai.pdf §3:
  - Free tier RAM is 256 MB. draft.md §5 already states 256.
  - Connection URI host: SUPERSEDED at 1.0.1, see below. The 1.0.0 entry read "the host is
    *.databases.cognodb.cloud, not .com", following the brief. Checked against DNS and a live
    Bolt handshake on 2026-08-05, the opposite is true: cognodb.cloud is NXDOMAIN at the apex,
    and the provisioned instance answers on *.databases.cognodb.com. The brief §3 is wrong on
    this point. .env.example, CLAUDE.md, quickstart.md, both docs/ files and this file now say
    .com. console.cognodb.com, the web console, is a separate host from the database.
  - The brief states the password is shown exactly once. draft.md §5 claims the console
    reveal button works. Treated as unverified; the brief wins until proven otherwise.

Scope note on Principle VII:
  - The "ownership diagram is supplementary and stays supplementary" sub-principle states in
    full what draft.md §14 carries as a bare "no force directed graph as a primary view".
    Nothing is relaxed by the longer form: the diagram MUST add no fact, no stored data, no
    query and no request, its layout MUST be deterministic, and nodes MUST NOT move on
    selection. Sourced from draft.md §14 and spec FR-038 to FR-049.

Dependency policy note:
  - No visualisation library is denied by name. The supplementary ownership diagram
    (spec User Story 6) uses @xyflow/react + @dagrejs/dagre; d3, cytoscape and
    react-force-graph are available if a later need argues for them, subject to the same
    Principle II justification every dependency carries. FR-045's determinism requirement
    is what actually constrains the choice, not a list. No graph library is denied by name:
    a list of forbidden names answers a requirement question with a taste answer.

Content absorbed from other files:
  - AGENTS.md `nextjs-agent-rules` block → Principle VI (file itself left in place,
    see Governance "Absorbed documents").

Templates requiring updates:
  ✅ .specify/templates/plan-template.md  (Constitution Check derives gates from this
     file at plan time; left generic on purpose, per Principle I no gate list is copied)
  ✅ .specify/templates/spec-template.md  (no constitution-coupled section; no change needed)
  ✅ .specify/templates/tasks-template.md (task categories already cover the principle-driven
     work types; no principle mandates a new category)
  ✅ .claude/skills/speckit-*/SKILL.md    (all load this file by path at runtime; no stale
     principle names embedded)
  ✅ .env.example COGNODB_URI host set to *.databases.cognodb.com (1.0.1)
  ✅ CLAUDE.md Environment block set to .com, carrying the DNS and Bolt evidence so the fix
     does not get reverted by a plausible-looking edit back toward the brief (1.0.1)
  ✅ docs/wexa-ai-draft.md §5 host set to .com with the correction to the brief recorded
     inline; its 256 MB figure was already correct (1.0.1)
  ✅ docs/wexa-ai-SCAFFOLD.md §6 .env.example block set to .com (1.0.1)
  ✅ specs/001-beneficial-ownership-explorer/quickstart.md environment block and the
     inverted DNS troubleshooting row set to .com (1.0.1)
  ⚠ README.md (pending) must carry: "Why a graph database?", data model diagram, data
     provenance note, c0 limits note. Tracked by draft.md §13, not restated here.

Deferred TODOs: none.
-->

# Ownership Trace Constitution

Beneficial ownership tracing over a graph database, built for the Wexa AI 48 hour
assignment. This document governs **how** the repo is written. `docs/wexa-ai.pdf` is the
assignment brief and the highest authority in the repo. `docs/wexa-ai-draft.md` governs
**what** is built and `docs/wexa-ai-SCAFFOLD.md` governs how it stands up; both are
derived from the brief and both MUST yield to it where they disagree.

## Core Principles

### I. Single Source of Truth

Every fact, string and behaviour lives in exactly one module, and every other module
imports it.

- All Cypher MUST live in `lib/queries.ts` as exported `Q<n>_*` constants. Never in a
  route handler, a component, or a seed script.
- Percent conversion MUST happen only in `lib/format.ts`. Shares are 0 to 1 fractions
  everywhere else; a `0.25` reaching a component as `25` is a bug.
- `lib/mappers.ts` is the only module allowed to see a Neo4j driver record. Types cross
  that boundary, records do not.
- The icon vocabulary MUST be re-exported from `lib/icons.ts`. No file imports
  `lucide-react` directly.
- Design tokens MUST override shadcn's `:root` in `app/globals.css`. No parallel token
  system beside it.
- No barrel files. No `index.ts` re-exports. One hop from usage to definition.

Rationale: the assignment is graded on "a codebase you would be comfortable walking us
through line by line". A reviewer must be able to point at any concern and be shown one
file. Duplicated Cypher or a second rounding helper is how the demo and the explanation
drift apart.

### II. Reusable Before Bespoke

Reach for what exists before writing anything new.

- Check `components/ui/` (shadcn), then `lib/`, then write. Extend the existing
  primitive; do not fork a near-copy of it.
- The second occurrence of any logic MUST be extracted, not copy-pasted. The first
  occurrence stays inline.
- shadcn/ui is the only component library and `lucide-react` the only icon set. A second
  of either is a rejected change, not a preference.
- A new dependency MUST be justified against `docs/wexa-ai-SCAFFOLD.md` §4 and defensible
  in the follow-up interview.

Rationale: at 48 hours, assembly speed beats novelty, and every hand-rolled primitive is
surface area that has to be explained and kept accessible.

### III. No Dead Code, No Redundancy (NON-NEGOTIABLE)

Nothing ships that nothing reaches.

- Every export MUST be reachable from a route, a page, a script, or a test. Unreachable
  code MUST be deleted before merge.
- No commented-out code. No `// TODO: later` abstractions. No speculative parameters,
  options objects, or config flags for cases that are not in scope. Git holds the history.
- No wrapper that only forwards its arguments. No type that only aliases another.
- No duplicated constant, threshold, label or query fragment. If two files need it, it
  moves to `lib/`.
- A leading underscore marks a parameter that is unused on purpose in a required
  signature. It MUST NOT be used to silence a real warning.
- Scaffold stubs are the one allowed exception and MUST either throw `not implemented` or
  return a documented `501`, so an unfinished slot fails loudly instead of lying.

Rationale: dead code is indistinguishable from working code during a walkthrough, and
answering "what does this do?" with "nothing, it is left over" is the failure this
principle exists to prevent.

### IV. Thin Layers, Arithmetic In The Database

Each layer does one job and hands off.

- Route handlers: read params, validate, call `read()`, map, return. Past roughly 20
  lines, logic has leaked and MUST move back into `lib/`.
- Ownership arithmetic MUST happen in Cypher, never in TypeScript. `reduce()` multiplies
  the chain and `sum()` aggregates across paths; recomputing either in JavaScript is a
  defect even when the number matches.
- Mappers convert shapes. They MUST NOT filter, sort, or compute.
- Components render and hold UI state. SWR owns fetched data; React state owns UI state.
  Server data MUST NOT be mirrored into React state, and a pure UI toggle MUST NOT be put
  into SWR. There is no global store.

Rationale: the graph database earning its place is the thesis of the submission. Moving
the path arithmetic into application code deletes the argument.

### V. Query Discipline (NON-NEGOTIABLE)

Every Cypher statement, in the app and in the seed, obeys all of the following.

- Parameterised only, through the official Neo4j driver. No template literal ever builds a
  query string, and no custom Bolt client.
- Every variable-length pattern is bounded (`*1..6`, never `*`) and every read query has a
  `LIMIT`.
- The query set MUST include at least one traversal of two hops or more, and at least one
  query a relational database would find awkward. Q1 and Q2 are those queries; if either
  is ever simplified into something a `JOIN` would do, the submission has lost its thesis.
- Threshold filtering happens **after** summing across paths. Filtering before hides the
  sub threshold aggregation pattern the product exists to find.
- `percent` is stored as a 0 to 1 fraction. Comparisons use the raw value; rounding happens
  only at render.
- Constraints and indexes are created before seeding. Seeding is idempotent (`MERGE`),
  nodes first then relationships, batched with `UNWIND`.
- The driver is a singleton with `maxConnectionPoolSize: 10` and
  `disableLosslessIntegers: true`. A `{low, high}` object appearing in `lib/mappers.ts`
  means that flag was lost.
- Core openCypher only. No APOC, no GDS.
- Each query MUST be run once against CognoDB, not only against local Neo4j, before the
  next one is written.

Rationale: the CognoDB free (c0) instance is burstable 0.5 vCPU with **256 MB RAM**, 1 GB
disk and 200 connections. These are not style rules; an unbounded traversal takes down the
instance the reviewer is asked to click through, and parameterised Cypher over the official
driver is a stated requirement of the brief, not a preference.

### VI. Framework Truth Comes From Local Docs

This is not the Next.js in the model's training data. This version has breaking changes
across APIs, conventions and file structure.

- Before writing framework code, read the relevant guide in `node_modules/next/dist/docs/`
  (resolved from the repo root; in a monorepo the `next` package may not be visible from
  the root). Heed deprecation notices.
- `params` and `searchParams` are Promises in every dynamic route handler and every
  dynamic page, and MUST be awaited.
- Turbopack is the default bundler for `next build` as well as `next dev`. When a build
  behaves oddly, that is the first variable to check, not webpack config.
- `AGENTS.md` carries this same block and is rewritten by `next dev` (see
  `node_modules/next/dist/server/lib/generate-agent-files.js`). Deleting it from a diff
  only recreates the uncommitted change; commit it alongside the work.

Rationale: framework guesses from stale training data are the highest frequency source of
wrong code in this repo, and they fail at build time on the deploy that is a mandatory
deliverable.

### VII. Closed Scope, Complete States

- `docs/wexa-ai-draft.md` §14 is a hard boundary. No uploads, no auth, no admin, no write
  path, no external API, nothing depending on APOC or GDS. Features not in that document
  MUST NOT be added.
- **The ownership diagram is supplementary and stays supplementary.** §14 permits a small
  supplementary graph once the path breakdown, the flags panel and the compare view are
  finished, and forbids a graph as the primary view. The written chain breakdown is the
  answer; the diagram is a second reading of numbers already on the page and MUST add no
  fact of its own, no stored data, no query and no request. Its layout MUST be
  deterministic: same data at the same threshold, same arrangement, with no physics
  simulation and no settling animation. Nodes MUST NOT move when a selection changes.
  Library defaults that contradict this — dragging, panning, zooming, free positioning —
  MUST be switched off rather than inherited.
- Every data view MUST implement all four states: loading (skeleton shaped like the
  result, not a spinner), empty (with an offered next action), not found (with nearest
  matches), and database unreachable (plain explanation plus retry, never a stack trace).
  A view missing one of these is incomplete, not "polish pending".
- Accessibility floor, unannounced and non optional: responsive to mobile, visible
  keyboard focus, accessible contrast, `aria-label` on icon only buttons, `aria-hidden`
  on decorative icons, and motion gated behind `prefers-reduced-motion`.
- Meaning carrying tokens are reserved. `--flag` and the `TriangleAlert` glyph appear on
  red flags and nowhere else. Using either on a hover, a neutral badge, or a call to
  action drains the flag panel of force.

Rationale: scope creep is the documented failure mode for this assignment, and the four
states plus design quality are explicitly graded.

## Stack, Data And Security Constraints

**Locked stack.** Next.js 16 App Router, React 19.2, TypeScript strict, Tailwind v4
(CSS first, there is no `tailwind.config.js`), shadcn/ui, `lucide-react`, SWR,
`neo4j-driver` pinned to `^5.28.3`, `@xyflow/react` with `@dagrejs/dagre` for the
supplementary diagram, `tsx`, Vitest, npm. Node 24.x (22 LTS minimum).

The 5.x driver pin is deliberate: CognoDB documents Bolt 5.0 to 5.4, and the 6.x line may
break API across a major. Verifying 6.x against CognoDB is welcome; it gets recorded in
the README as a compatibility finding, never a silent bump.

**Denied dependencies.** Prisma, Drizzle, Neogma, neode, MUI, Chakra, Mantine, HeroUI,
Heroicons, Phosphor, react-icons, Radix Icons, Redux, Zustand, Jotai, Framer Motion,
dotenv, axios, `@testing-library/*`, jsdom. Adding one of these is a decision that MUST be
defended in the interview.

No visualisation library is denied. The supplementary ownership diagram uses
`@xyflow/react` with `@dagrejs/dagre`, chosen because Principle VII's diagram requirements
call for a deterministic layered arrangement rather than a physics simulation. That
requirement, not a list of forbidden names, is what constrains the choice; any library
meeting it is admissible under the Principle II justification every dependency carries.

**Secrets.** `COGNODB_URI`, `COGNODB_USER` and `COGNODB_PASSWORD` come from the
environment only. `.env.example` is committed with empty values; `.env*` is gitignored
with a `!.env.example` negation. A real password MUST NOT reach git history, a log line,
an error message, or a client payload. A driver `ServiceUnavailable` or `SessionExpired`
maps to a `503` with a clean message, never a leaked connection string.

The brief states the CognoDB password is displayed exactly once at instance creation.
Treat it that way: store it in `.env.local` and in Vercel project settings the moment it is
issued. Do not rely on being able to reveal it again.

**Connection URI.** The host is `bolt+s://<instance-id>.databases.cognodb.com`, ending in
**`.com`**. The brief §3 says `.cloud` and it is wrong: the `cognodb.cloud` zone is NXDOMAIN
at the apex, so no host under it can ever resolve, while `<instance-id>.databases.cognodb.com`
resolves and negotiates Bolt 5.4. Verified against the provisioned instance on 2026-08-05.
`console.cognodb.com` is the web console and is a different host from the database; the two
MUST NOT be conflated. A `.cloud` database host fails with a DNS error, which reads nothing
like an auth or credential problem and costs time to diagnose. Take the URI from the console
verbatim and do not edit it toward the brief.

**Data provenance.** All ownership data is synthetic and MUST be stated as such in the
README and visible in the UI framing. Names are fictional. The stated reason is that open
registers record ownership only in bands and omit sub 25% holdings entirely, so the
central pattern cannot be shown from any open dataset.

**Instance budget.** Roughly 3,000 companies and 1,200 people. The brief permits a few
thousand up to a few hundred thousand nodes; this project deliberately sits at the bottom
of that range, because 256 MB of RAM makes a large graph a demo risk with no graded upside.
Core scenario data lives in `scripts/seed/core.ts` and reads like prose; generated filler
lives in `scripts/seed/background.ts` and never mixes with the planted patterns.

## Source Brief Requirements

Taken directly from `docs/wexa-ai.pdf`. These are acceptance criteria, not preferences, and
they are recorded here because the derived documents restate some of them inaccurately.

- **README** MUST contain: the use case, a "Why a graph database?" section arguing what the
  model gains over a relational schema, a data model diagram, setup and run instructions
  including how to create the CognoDB instance, the main queries explained, and UI
  screenshots.
- **Hosted demo link and a short screen recording are mandatory.** Any free hosting tier is
  acceptable. Neither may be dropped for time.
- **Seed data is loaded by a script in the repo.** Realistic, not a fixture pasted into the
  app.
- **A non-technical person MUST be able to use the app** to explore the use case. Layout,
  navigation, loading and empty states, and readable typography are explicitly graded.
- **Graceful handling of an unreachable database** is a named requirement, not an edge case.
- **Submission**: GitHub repository, emailed to `hr@wexa.ai` with subject
  `CognoDB Assignment 2 – <Your Name>`, within 48 hours. If the repo stays private, access
  MUST be granted to the reviewers.
- **The CognoDB instance stays running** until Wexa responds, so they can try the app
  against live data. Do not tear it down after recording the demo.
- **AI coding assistants are permitted.** The stated condition is that every part of the
  submission can be explained and defended in the follow up interview. That condition is
  the reason Principles I, III and IV exist.

## Development Workflow And Quality Gates

**Adding a feature**, in order:

1. Write the Cypher in `lib/queries.ts` as a named `Q<n>_*` constant, numbered to match
   `docs/wexa-ai-draft.md` §8.
2. Run it against CognoDB.
3. Add or reconcile the domain type in `lib/types.ts`.
4. Add the mapper in `lib/mappers.ts`.
5. Add the route handler: params, `read()`, map, return, wrapped in `try/catch` with
   `errorResponse(err)`.
6. Fetch with SWR, `keepPreviousData: true` on anything the threshold slider drives.
7. Implement all four states.
8. Any precision change goes in `lib/format.ts`, never at the call site.

**Testing policy.** Vitest, `environment: 'node'`, `include: ['{lib,scripts}/**/*.test.ts']`.
Tests prove the Cypher and the path arithmetic. React components MUST NOT be tested: no
jsdom, no Testing Library. No snapshot tests. Lint rules MUST NOT be disabled inline to
make a test or a build pass; fix the code or change the rule config deliberately.

**Merge gates.** `npm run lint`, `npm run typecheck` and `npm run build` pass. No
unreachable export. No stray `console.log`. No secret in the diff. Every touched query
verified against CognoDB.

**Generated files are not edited by hand:** `package-lock.json`, `next-env.d.ts`, `.next/`,
and the `<!-- BEGIN:nextjs-agent-rules -->` block in `AGENTS.md`.

**Deploy early.** A successful Vercel deploy of the shell, with env vars set, is a day one
task. Proving the deploy late is how a mandatory hosted demo requirement becomes an hour
46 failure.

## Governance

This constitution supersedes ad hoc practice and habit. Authority runs in this order:

1. `docs/wexa-ai.pdf`, the assignment brief. Absolute. Anything contradicting it is a defect.
2. This constitution, on **how** code is written.
3. `docs/wexa-ai-draft.md` and `docs/wexa-ai-SCAFFOLD.md`, on **what** is built and how the
   repo stands up. Where they disagree with this file about product scope or data model,
   they win and this file is stale and MUST be corrected. Where they disagree with the
   brief, they are wrong and MUST be corrected in place, with the correction called out in
   the commit message.
4. `CLAUDE.md`, operational quick reference only.

**Absorbed documents.** The `nextjs-agent-rules` block from `AGENTS.md` now lives here as
Principle VI. The file itself stays on disk because `next dev` regenerates it on every run
and `CLAUDE.md` imports it; removing it produces a diff that immediately returns.
`CLAUDE.md` MUST NOT restate a principle from this file in its own words. Where it already
does, the shorter form there points here.

**Amendments.** Any change to this file is a deliberate edit with a stated reason in the
commit body, plus the Sync Impact Report at the top updated in the same commit. Versioning
is semantic: MAJOR for a removed or redefined principle, MINOR for a new principle or a
materially expanded section, PATCH for clarification and wording.

**Compliance.** Every plan produced by `/speckit-plan` MUST fill its Constitution Check
gate from this file. Any violation MUST be recorded in that plan's Complexity Tracking
table with the simpler alternative that was rejected and why. An unjustified violation
blocks the change. The final gate is the one the assignment itself sets: every code path
must be explainable line by line in a follow up interview.

**Version**: 1.0.1 | **Ratified**: 2026-08-05 | **Last Amended**: 2026-08-05
