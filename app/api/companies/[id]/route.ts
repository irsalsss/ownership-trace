import { errorResponse } from '@/lib/errors'

/**
 * GET /api/companies/:id → Q8 company detail.
 *
 * Next 16: `params` is a Promise and must be awaited (SCAFFOLD §8). This
 * applies to every dynamic route handler and page in the tree.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    // const [row] = await read(Q8_COMPANY_DETAIL, { id })
    // if (!row) throw new ApiError('NOT_FOUND', `No company with id ${id}`)
    // return Response.json(toCompany(row))
    return Response.json(
      { error: 'NOT_IMPLEMENTED', message: `Q8 unwritten for id ${id} — see lib/queries.ts` },
      { status: 501 }
    )
  } catch (err) {
    return errorResponse(err)
  }
}
