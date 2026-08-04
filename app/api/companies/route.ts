import { errorResponse } from '@/lib/errors'

/**
 * GET /api/companies?q=<fragment> → Q7 company search.
 *
 * Handler shape (SCAFFOLD §5): read params, call read(), map, return. If this
 * grows past ~20 lines, logic has leaked out of lib/.
 */
export async function GET(req: Request) {
  try {
    const q = new URL(req.url).searchParams.get('q')?.trim() ?? ''
    if (q.length < 2) return Response.json([])

    // const rows = await read(Q7_SEARCH_COMPANIES, { q, limit: 10 })
    // return Response.json(rows.map(toCompanySummary))
    return Response.json(
      { error: 'NOT_IMPLEMENTED', message: 'Q7 unwritten — see lib/queries.ts' },
      { status: 501 }
    )
  } catch (err) {
    return errorResponse(err)
  }
}
