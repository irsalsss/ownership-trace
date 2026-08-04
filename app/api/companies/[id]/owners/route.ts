import { ApiError, errorResponse } from '@/lib/errors'

/** Threshold the UI slider starts at, as a 0–1 fraction. */
const DEFAULT_THRESHOLD = 0.25

/**
 * GET /api/companies/:id/owners?threshold=<0–1> → Q1 beneficial owners.
 *
 * The threshold slider refetches on every change, so this is the hottest
 * endpoint in the app. Keep it thin.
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

    // const rows = await read(Q1_BENEFICIAL_OWNERS, { id, threshold })
    // return Response.json(rows.map(toBeneficialOwner))
    return Response.json(
      {
        error: 'NOT_IMPLEMENTED',
        message: `Q1 unwritten for id ${id} at threshold ${threshold} — see lib/queries.ts`,
      },
      { status: 501 }
    )
  } catch (err) {
    return errorResponse(err)
  }
}
