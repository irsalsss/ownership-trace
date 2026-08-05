/**
 * Neo4j record → domain type. The only place that knows what a driver record
 * looks like. Types cross the `lib/` boundary; records do not.
 *
 * **Every function here is a shape assertion.** None of them filters, sorts or
 * computes: Q1 builds its nested maps in Cypher and Q8 drops its empty
 * `OPTIONAL MATCH` rows in Cypher, precisely so that this file has no exception
 * to that rule (Principle IV, research R19). A `.filter()` appearing below is the
 * signal that a query stopped doing its job.
 *
 * `disableLosslessIntegers: true` is set on the driver (lib/neo4j.ts), so
 * integers arrive as plain numbers here, not `{low, high}` objects. If you ever
 * see a `{low, high}` in this file, that flag has been lost.
 */

import type {
  BeneficialOwner,
  Company,
  CompanySummary,
  Director,
  Flag,
  NodeKind,
  OwnershipPath,
  PathNode,
  Shareholder,
  SharedOwner,
} from '@/lib/types'

type Row = Record<string, unknown>

/** Q1 row → BeneficialOwner, including its nested chains. */
export function toBeneficialOwner(row: Row): BeneficialOwner {
  return {
    id: row.id as string,
    name: row.name as string,
    effective: row.effective as number,
    pathCount: row.pathCount as number,
    paths: (row.paths as Row[]).map(toOwnershipPath),
  }
}

function toOwnershipPath(path: Row): OwnershipPath {
  return {
    nodes: (path.nodes as Row[]).map(toPathNode),
    weights: path.weights as number[],
    effective: path.percent as number,
  }
}

function toPathNode(node: Row): PathNode {
  return {
    id: node.id as string,
    name: node.name as string,
    kind: node.kind as NodeKind,
  }
}

/** Q7 row → CompanySummary. */
export function toCompanySummary(row: Row): CompanySummary {
  return {
    id: row.id as string,
    name: row.name as string,
    jurisdiction: row.jurisdiction as string,
    isBidder: row.isBidder as boolean,
  }
}

/** Q8 row → Company. */
export function toCompany(row: Row): Company {
  return {
    id: row.id as string,
    name: row.name as string,
    jurisdiction: row.jurisdiction as string,
    jurisdictionName: (row.jurisdictionName as string | null) ?? null,
    isOffshore: row.isOffshore as boolean,
    incorporated: row.incorporated as number,
    status: row.status as Company['status'],
    isBidder: row.isBidder as boolean,
    directors: (row.directors as Row[]).map(toDirector),
    shareholders: (row.shareholders as Row[]).map(toShareholder),
  }
}

function toDirector(row: Row): Director {
  return { name: row.name as string, role: row.role as string }
}

function toShareholder(row: Row): Shareholder {
  return {
    name: row.name as string,
    percent: row.percent as number,
    kind: row.kind as NodeKind,
  }
}

/**
 * Q2 row → SharedOwner. `meetingPoint` is merged in by the route, which runs one
 * Q3 per shared owner.
 */
export function toSharedOwner(row: Row): SharedOwner {
  return {
    id: row.id as string,
    name: row.name as string,
    holdings: (row.holdings as Row[]).map(holding => ({
      companyId: holding.companyId as string,
      companyName: holding.companyName as string,
      effective: holding.effective as number,
    })),
    meetingPoint: null,
  }
}

/**
 * Q3 row → the `meetingPoint` on a SharedOwner. Separate from `toSharedOwner`
 * because the two come from two queries; the route runs one Q3 per Q2 row and
 * merges them. Keeping it here is what stops the compare handler from reading a
 * driver record directly.
 */
export function toMeetingPoint(row: Row): NonNullable<SharedOwner['meetingPoint']> {
  return {
    id: row.id as string,
    name: row.name as string,
    reach: row.reach as number,
  }
}

/** Q4 row → the sub-threshold-aggregation variant of Flag. */
export function toSubThresholdFlag(row: Row): Flag {
  return {
    kind: 'sub-threshold-aggregation',
    personId: row.personId as string,
    name: row.name as string,
    total: row.total as number,
    largestSinglePath: row.largestSinglePath as number,
  }
}

/**
 * Q5 row → the circular-ownership variant of Flag.
 *
 * `cycle` and `cycleIds` pass through unchanged. Q5 already returns them
 * positionally aligned, so zipping, trimming or re-ordering them here would be a
 * mapper that had started computing.
 */
export function toCircularFlag(row: Row): Flag {
  return {
    kind: 'circular-ownership',
    cycle: row.cycle as string[],
    cycleIds: row.cycleIds as string[],
  }
}

/** Q6 row → the dormant-shareholder variant of Flag. */
export function toDormantShareholderFlag(row: Row): Flag {
  return {
    kind: 'dormant-shareholder',
    companyId: row.companyId as string,
    name: row.name as string,
    jurisdiction: row.jurisdiction as string,
    incorporated: row.incorporated as number,
  }
}
