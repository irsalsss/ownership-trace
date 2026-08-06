import { ApiError, errorResponse } from '@/lib/errors'
import { toMeetingPoint, toSharedOwner } from '@/lib/mappers'
import { read } from '@/lib/neo4j'
import { Q2_SHARED_OWNERS, Q3_MEETING_POINT } from '@/lib/queries'
import { enforceCompareLimit } from '@/lib/rateLimit'
import { parseThreshold } from '@/lib/request'
import type { ComparisonResult, SharedOwner } from '@/lib/types'

const MIN_COMPANIES = 2
const MAX_COMPANIES = 4

/**
 * How many Q3 lookups may be in flight at once.
 *
 * Q2 returns up to ten shared controllers and the route runs one Q3 per row.
 * Firing all ten through `Promise.all` took ten sessions from a pool of ten
 * (`maxConnectionPoolSize`, lib/neo4j.ts), so a single compare request could hold
 * the entire pool and a second concurrent one sat on
 * `connectionAcquisitionTimeout` for ten seconds before failing as a 503 — an
 * outage the database was never actually having.
 *
 * Four leaves headroom for the rest of the app while keeping the fan-out worth
 * having: ten lookups finish in three waves rather than one.
 */
const Q3_CONCURRENCY = 4

/** Run `task` over `items`, at most `limit` at a time, preserving order. */
async function mapWithLimit<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0

  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index])
    }
  })

  await Promise.all(workers)
  return results
}

/**
 * POST /api/compare → Q2, then one Q3 per shared owner.
 *
 * POST rather than GET because the input is a list.
 *
 * **Deduplication is a correctness rule, not hygiene.** Q2 begins
 * `UNWIND $companyIds AS cid`, so a repeated id produces two `holdings` rows for
 * one company, clears `size(holdings) >= 2`, and reports a company as sharing
 * control with itself — a false positive in the view whose entire output is a
 * claim that two companies are connected. Dedupe first, *then* count (R5).
 *
 * There is no `companies` echo: the compare page already holds the selection it
 * is rendering, and `holdings[].companyName` names the companies inside each
 * result (R18).
 */
export async function POST(req: Request) {
  try {
    enforceCompareLimit(req)
    const body: unknown = await req.json().catch(() => null)
    if (typeof body !== 'object' || body === null) {
      throw new ApiError('BAD_REQUEST', 'Expected a JSON body')
    }

    const { companyIds: rawIds, threshold: rawThreshold } = body as {
      companyIds?: unknown
      threshold?: unknown
    }

    if (!Array.isArray(rawIds) || !rawIds.every(id => typeof id === 'string')) {
      throw new ApiError('BAD_REQUEST', 'companyIds must be an array of company ids')
    }

    const companyIds = [...new Set(rawIds as string[])]
    if (companyIds.length < MIN_COMPANIES || companyIds.length > MAX_COMPANIES) {
      throw new ApiError(
        'BAD_REQUEST',
        `Compare between ${MIN_COMPANIES} and ${MAX_COMPANIES} distinct companies.`
      )
    }

    // No cast: `parseThreshold` takes `unknown` precisely because this value
    // arrives from a JSON body nobody has checked. The cast that used to sit
    // here claimed a type the parser then trusted, and `{"threshold": true}`
    // came through as a 100% threshold on that promise.
    const threshold = parseThreshold(rawThreshold)

    const rows = await read(Q2_SHARED_OWNERS, { companyIds, threshold })
    const sharedOwners: SharedOwner[] = await mapWithLimit(
      rows.map(toSharedOwner),
      Q3_CONCURRENCY,
      async owner => {
        const [meetingPoint] = await read(Q3_MEETING_POINT, {
          personId: owner.id,
          companyIds,
        })
        return {
          ...owner,
          meetingPoint: meetingPoint ? toMeetingPoint(meetingPoint) : null,
        }
      }
    )

    const result: ComparisonResult = { sharedOwners }
    return Response.json(result)
  } catch (err) {
    return errorResponse(err)
  }
}
