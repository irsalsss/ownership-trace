import { ApiError, errorResponse } from '@/lib/errors'

const DEFAULT_THRESHOLD = 0.25
const MAX_COMPANIES = 5

/**
 * POST /api/compare → Q2 + Q3.
 *
 * POST rather than GET because the input is a list of company ids and the
 * compare picker can hold several. Body: `{ ids: string[], threshold?: number }`.
 */
export async function POST(req: Request) {
  try {
    const body: unknown = await req.json().catch(() => null)
    if (typeof body !== 'object' || body === null) {
      throw new ApiError('BAD_REQUEST', 'Expected a JSON body')
    }

    const { ids, threshold: rawThreshold } = body as {
      ids?: unknown
      threshold?: unknown
    }

    if (!Array.isArray(ids) || ids.length < 2 || !ids.every(id => typeof id === 'string')) {
      throw new ApiError('BAD_REQUEST', 'ids must be an array of at least 2 company ids')
    }
    if (ids.length > MAX_COMPANIES) {
      throw new ApiError('BAD_REQUEST', `At most ${MAX_COMPANIES} companies can be compared`)
    }

    const threshold = rawThreshold === undefined ? DEFAULT_THRESHOLD : Number(rawThreshold)
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
      throw new ApiError('BAD_REQUEST', 'threshold must be a number between 0 and 1')
    }

    // const [facts, shared] = await Promise.all([
    //   read(Q3_COMPARE_FACTS, { ids }),
    //   read(Q2_SHARED_OWNERS, { ids, threshold }),
    // ])
    // return Response.json(toComparisonResult(facts, shared))
    return Response.json(
      {
        error: 'NOT_IMPLEMENTED',
        message: `Q2/Q3 unwritten for ${ids.length} ids at threshold ${threshold} — see lib/queries.ts`,
      },
      { status: 501 }
    )
  } catch (err) {
    return errorResponse(err)
  }
}
