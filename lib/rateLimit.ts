/**
 * A per-IP request budget for the five route handlers, held in this process's
 * memory.
 *
 * **What this defends against.** Every endpoint is unauthenticated and on a
 * public URL, and each one spends a connection from a pool of ten
 * (`maxConnectionPoolSize`, lib/neo4j.ts) with a ten-second acquisition timeout.
 * `/api/compare` is the sharp end: one POST issues Q2 plus up to ten `*1..6`
 * traversals for Q3. A loop of POSTs holds the pool, and every other reader then
 * waits out `connectionAcquisitionTimeout` and is told the database is
 * unavailable — a 503 reporting an outage the database was never having. The
 * budget below turns that into a cheap 429 for the caller doing the looping and
 * leaves the pool for everyone else.
 *
 * **What it honestly is not.** The counters live in a module-level `Map`, so on
 * Vercel they are per-lambda-instance. Two concurrent instances carry two
 * independent budgets, a cold start begins at zero, and nothing here is shared
 * or durable. This is best-effort by construction, and the point is bounding
 * what a single hot instance will do to one small database, not global
 * enforcement. Global enforcement needs shared state — Upstash, Vercel KV,
 * a gateway rule — which is a dependency and an account this project does not
 * have. Recorded rather than implied, so nobody reads more protection into this
 * module than it offers.
 *
 * **The IP is the one the platform tells us.** `x-forwarded-for` is trivially
 * forged against a bare Node server; behind Vercel's proxy it is set by the
 * platform and the leftmost entry is the client. A caller who does forge it
 * spreads themselves across buckets and reaches the same ceiling the shared
 * fallback bucket would have given them, so the failure mode is "no worse than
 * having no header at all".
 */

import { ApiError } from '@/lib/errors'

interface Budget {
  /** Distinct bucket namespace, so a compare POST cannot spend a read budget. */
  readonly name: string
  /** Requests permitted inside one window. */
  readonly limit: number
  /** Window length, in milliseconds. */
  readonly windowMs: number
}

/**
 * Sized against how the app actually behaves, not against a round number.
 *
 * The threshold slider is the hottest path: dragging it refetches owners and
 * flags on every settled change, and `hooks/useDebounce` already thins that out.
 * A reader working through a company at speed lands well under 120 requests a
 * minute across all read endpoints, so the ceiling only bites on a script.
 */
const READ_BUDGET: Budget = { name: 'read', limit: 120, windowMs: 60_000 }

/**
 * A tenth of the read budget, because one compare request is not one query.
 *
 * Q2 plus up to ten Q3 traversals means a single POST can cost eleven round
 * trips where a read endpoint costs one or three. Twelve per minute is more
 * than the compare page can produce by hand — the picker takes two to four
 * companies and the reader has to change the selection to ask again.
 */
const COMPARE_BUDGET: Budget = { name: 'compare', limit: 12, windowMs: 60_000 }

interface Window {
  count: number
  /** Epoch ms at which this window expires and the count starts over. */
  resetAt: number
}

/**
 * One entry per active caller. Bounded, because an unbounded `Map` keyed by
 * attacker-supplied strings is the memory leak that replaces the problem being
 * fixed. Expired windows are swept lazily on write, and if the map is still over
 * the cap after a sweep the oldest keys go — `Map` iterates in insertion order,
 * so "oldest" is free.
 */
const windows = new Map<string, Window>()
const MAX_TRACKED_KEYS = 5_000

function evict(now: number): void {
  for (const [key, window] of windows) {
    if (window.resetAt <= now) windows.delete(key)
  }
  if (windows.size <= MAX_TRACKED_KEYS) return

  const excess = windows.size - MAX_TRACKED_KEYS
  let dropped = 0
  for (const key of windows.keys()) {
    windows.delete(key)
    if (++dropped >= excess) break
  }
}

/**
 * The client address, or a single shared bucket when the platform did not say.
 *
 * A missing header is the local `next dev` case and the direct-to-origin case.
 * Falling back to one shared bucket is deliberate: it keeps the ceiling in force
 * rather than handing an unidentified caller an unlimited budget, at the cost of
 * every anonymous caller sharing one budget. On Vercel the header is always
 * present, so this is the development path.
 */
function clientKey(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')
  const first = forwarded?.split(',')[0]?.trim()
  return first && first.length > 0 ? first : 'unidentified'
}

/**
 * Count one request against `budget` and throw a 429 once it is spent.
 *
 * Throws rather than returning a verdict so the guard is one line at the top of
 * a handler and the failure flows through the `try/catch` and `errorResponse`
 * every handler already has. Nothing about the shape of a route handler changes
 * to accommodate it.
 */
function consume(req: Request, budget: Budget): void {
  const now = Date.now()
  const key = `${budget.name}:${clientKey(req)}`

  const existing = windows.get(key)
  if (!existing || existing.resetAt <= now) {
    evict(now)
    windows.set(key, { count: 1, resetAt: now + budget.windowMs })
    return
  }

  existing.count += 1
  if (existing.count > budget.limit) {
    const seconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1_000))
    throw new ApiError(
      'RATE_LIMITED',
      `Too many requests. Try again in about ${seconds} second${seconds === 1 ? '' : 's'}.`
    )
  }
}

/** Guard for the four read endpoints. One line, at the top of the handler. */
export function enforceReadLimit(req: Request): void {
  consume(req, READ_BUDGET)
}

/** Guard for `POST /api/compare`, which fans out and gets a tighter budget. */
export function enforceCompareLimit(req: Request): void {
  consume(req, COMPARE_BUDGET)
}

/**
 * Test seam. The counters outlive a single request by design, which also means
 * they outlive a single test — without this, budget assertions depend on the
 * order the test file happens to run in.
 */
export function resetRateLimitsForTest(): void {
  windows.clear()
}
