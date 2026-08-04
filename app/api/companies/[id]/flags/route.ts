import { ApiError, errorResponse } from '@/lib/errors'

const DEFAULT_THRESHOLD = 0.25

/**
 * GET /api/companies/:id/flags?threshold=<0–1> → Q4 + Q5 + Q6.
 *
 * Three queries, one endpoint, one flat `Flag[]` response. The UI renders a
 * single panel, so splitting this into three round trips would buy nothing but
 * three loading states.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const raw = new URL(req.url).searchParams.get('threshold')
    const threshold = raw === null ? DEFAULT_THRESHOLD : Number(raw)

    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
      throw new ApiError('BAD_REQUEST', 'threshold must be a number between 0 and 1')
    }

    // const [circular, shared, opaque] = await Promise.all([
    //   read(Q4_CIRCULAR_OWNERSHIP, { id }),
    //   read(Q5_SHARED_OWNER_FLAG, { id, threshold }),
    //   read(Q6_OPAQUE_CHAIN, { id, threshold }),
    // ])
    // return Response.json([...circular, ...shared, ...opaque].map(toFlag))
    return Response.json(
      {
        error: 'NOT_IMPLEMENTED',
        message: `Q4/Q5/Q6 unwritten for id ${id} at threshold ${threshold} — see lib/queries.ts`,
      },
      { status: 501 }
    )
  } catch (err) {
    return errorResponse(err)
  }
}
