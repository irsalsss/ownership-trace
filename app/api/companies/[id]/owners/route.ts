import { errorResponse } from '@/lib/errors'
import { toBeneficialOwner } from '@/lib/mappers'
import { read } from '@/lib/neo4j'
import { Q1_BENEFICIAL_OWNERS } from '@/lib/queries'
import { enforceReadLimit } from '@/lib/rateLimit'
import { parseThreshold } from '@/lib/request'

/**
 * GET /api/companies/:id/owners?threshold=<0–1> → Q1 beneficial owners.
 *
 * The threshold slider refetches on every change, so this is the hottest
 * endpoint in the app. Keep it thin.
 *
 * An empty array means no owner clears the threshold. That is a result the
 * client renders as an empty state naming the current threshold — never a 404.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    enforceReadLimit(req)
    const { id } = await params
    const threshold = parseThreshold(new URL(req.url).searchParams.get('threshold'))

    const rows = await read(Q1_BENEFICIAL_OWNERS, { companyId: id, threshold })
    return Response.json(rows.map(toBeneficialOwner))
  } catch (err) {
    return errorResponse(err)
  }
}
