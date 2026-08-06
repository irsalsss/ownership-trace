import { ApiError, errorResponse } from '@/lib/errors'
import { toCompany } from '@/lib/mappers'
import { read } from '@/lib/neo4j'
import { Q8_COMPANY_DETAIL } from '@/lib/queries'
import { enforceReadLimit } from '@/lib/rateLimit'

/**
 * GET /api/companies/:id → Q8 company detail.
 *
 * Next 16: `params` is a Promise and must be awaited (SCAFFOLD §8). This applies
 * to every dynamic route handler and page in the tree.
 *
 * 404 is reserved for a company id that does not exist. An empty owner list or
 * an empty flag list is a result, not a missing record.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    enforceReadLimit(req)
    const { id } = await params

    const [row] = await read(Q8_COMPANY_DETAIL, { companyId: id })
    if (!row) throw new ApiError('NOT_FOUND', 'No company with that id.')

    return Response.json(toCompany(row))
  } catch (err) {
    return errorResponse(err)
  }
}
