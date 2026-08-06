import { errorResponse } from '@/lib/errors'
import {
  toCircularFlag,
  toDormantShareholderFlag,
  toSubThresholdFlag,
} from '@/lib/mappers'
import { read } from '@/lib/neo4j'
import {
  Q4_SUB_THRESHOLD_AGGREGATION,
  Q5_CIRCULAR_OWNERSHIP,
  Q6_DORMANT_SHAREHOLDER,
} from '@/lib/queries'
import { enforceReadLimit } from '@/lib/rateLimit'
import { parseThreshold } from '@/lib/request'

/**
 * GET /api/companies/:id/flags?threshold=<0–1> → Q4 + Q5 + Q6.
 *
 * Three queries, one endpoint, one flat `Flag[]` so the panel maps once and
 * switches once. Splitting this into three round trips would buy nothing but
 * three loading states.
 *
 * Only Q5 ignores the threshold — a cycle is structural, not proportional. That
 * decision is made here, server-side, and not re-litigated in the panel.
 *
 * `[]` is a definite result: the clean bidder must produce it, and the panel
 * says "no flags found" rather than rendering an empty box.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    enforceReadLimit(req)
    const { id } = await params
    const threshold = parseThreshold(new URL(req.url).searchParams.get('threshold'))

    const [subThreshold, circular, dormant] = await Promise.all([
      read(Q4_SUB_THRESHOLD_AGGREGATION, { companyId: id, threshold }),
      read(Q5_CIRCULAR_OWNERSHIP, { companyId: id }),
      read(Q6_DORMANT_SHAREHOLDER, { companyId: id }),
    ])

    return Response.json([
      ...subThreshold.map(toSubThresholdFlag),
      ...circular.map(toCircularFlag),
      ...dormant.map(toDormantShareholderFlag),
    ])
  } catch (err) {
    return errorResponse(err)
  }
}
