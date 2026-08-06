import { errorResponse } from '@/lib/errors'
import { toCompanySummary } from '@/lib/mappers'
import { read } from '@/lib/neo4j'
import { Q7_SEARCH_COMPANIES } from '@/lib/queries'
import { enforceReadLimit } from '@/lib/rateLimit'

/**
 * GET /api/companies?q=<fragment> → Q7 company search.
 *
 * Handler shape (SCAFFOLD §5): read params, call read(), map, return. If this
 * grows past ~20 lines, logic has leaked out of lib/.
 *
 * A fragment shorter than two characters returns `[]` without touching the
 * database. An empty array is a valid result, never a 404 — the client renders
 * the empty state with the example chips still reachable.
 */
export async function GET(req: Request) {
  try {
    enforceReadLimit(req)
    const q = new URL(req.url).searchParams.get('q')?.trim() ?? ''
    if (q.length < 2) return Response.json([])

    const rows = await read(Q7_SEARCH_COMPANIES, { q })
    return Response.json(rows.map(toCompanySummary))
  } catch (err) {
    return errorResponse(err)
  }
}
