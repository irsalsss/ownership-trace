# Ownership Trace

Trace beneficial ownership through layered corporate structures. Enter a
company, see who ultimately owns it, at an adjustable ownership threshold, with
the multiplication chain shown rather than hidden.

Next.js 16 (App Router, Turbopack) · React 19 · Tailwind v4 · Neo4j over Bolt.

## Setup

Requires Node 22 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in the CognoDB credentials
npm run seed                 # constraints + scenario + background data
npm run dev                  # http://localhost:3000
```

For day-to-day iteration, run Neo4j locally rather than against CognoDB's free
tier, which is small and can pause when idle:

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

Verify every query against CognoDB as it is written, not at the end.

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

## Structure

| Path | Holds |
|---|---|
| `app/` | routes, pages and API route handlers |
| `components/` | UI, including `ui/` (shadcn primitives) and `states/` |
| `lib/` | driver, queries, types, mappers, formatting, errors |
| `scripts/` | seed entry point and its data modules |
| `docs/` | the two documents that govern this repo |

All Cypher lives in `lib/queries.ts` — one file, nothing scattered.

`CLAUDE.md` carries the full engineering contract: conventions, locked
decisions, the dependency allow/deny list, and what is still a stub. Read it
before changing anything structural.
