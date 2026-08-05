/**
 * Domain types. Hand-written on purpose — see SCAFFOLD §1 (no ORM/OGM).
 *
 * These are the shapes the UI consumes. `lib/mappers.ts` is the only place
 * allowed to turn a raw Neo4j record into one of these. Nothing outside
 * `lib/` should ever see a driver record.
 *
 * Reconciled against the real Q1–Q8 projections — see
 * `specs/001-beneficial-ownership-explorer/data-model.md` §3.
 *
 * One concept, two words, on purpose. The spec says **chain**, the code says
 * **path**. "Chain" is the reader's word and is the only one that reaches the
 * interface; "path" is the graph's word and stays inside `lib/`, the queries and
 * the type names. The mapper is the boundary.
 */

export type NodeKind = 'Person' | 'Company'

/** One element of an ownership chain, as projected by Q1. */
export interface PathNode {
  id: string
  name: string
  kind: NodeKind
}

/**
 * One route from an owner down to the target company.
 * Invariant: nodes.length === weights.length + 1.
 * weights[i] is the stake nodes[i] holds in nodes[i + 1].
 */
export interface OwnershipPath {
  nodes: PathNode[]
  /** Stakes in chain order, 0–1 fractions. */
  weights: number[]
  /** Product of weights, computed by Cypher's reduce(), 0–1. */
  effective: number
}

/** A beneficial owner, aggregated across every path that reaches the company. */
export interface BeneficialOwner {
  id: string
  name: string
  /** Sum of EVERY path's effective, computed by Cypher's sum(), 0–1. */
  effective: number
  /**
   * How many chains reach this owner. Counted before `paths` is capped, so it is
   * the figure the owner row displays — `paths.length` is not (R3).
   */
  pathCount: number
  /** Largest-first, capped at 20 by Q1. `pathCount > paths.length` means capped. */
  paths: OwnershipPath[]
}

/** Search hit (Q7). */
export interface CompanySummary {
  id: string
  name: string
  jurisdiction: string
  isBidder: boolean
}

export interface Director {
  name: string
  role: string
}

export interface Shareholder {
  name: string
  /** 0–1 fraction. */
  percent: number
  kind: NodeKind
}

/** Company detail (Q8). */
export interface Company {
  id: string
  name: string
  /** Code, e.g. "KY". */
  jurisdiction: string
  /** Full name from the Jurisdiction node, e.g. "Cayman Islands". Null when unregistered. */
  jurisdictionName: string | null
  isOffshore: boolean
  incorporated: number
  status: 'active' | 'dormant'
  isBidder: boolean
  directors: Director[]
  shareholders: Shareholder[]
}

export type FlagKind =
  | 'sub-threshold-aggregation'
  | 'circular-ownership'
  | 'dormant-shareholder'

/** Discriminated union — one flat array, one map, one switch (R12). */
export type Flag =
  | {
      kind: 'sub-threshold-aggregation'
      personId: string
      name: string
      /** 0–1. At or above the active threshold. */
      total: number
      /** 0–1. Below the active threshold. */
      largestSinglePath: number
    }
  | {
      kind: 'circular-ownership'
      /** Entity names in loop order, first repeated last. */
      cycle: string[]
      /**
       * Same order, same length. `cycle[i]` is the name of `cycleIds[i]`. FR-023
       * links on the id, never the name — two companies can share a display
       * name, not an id.
       */
      cycleIds: string[]
    }
  | {
      kind: 'dormant-shareholder'
      companyId: string
      name: string
      jurisdiction: string
      incorporated: number
    }

/** One shared controller in the compare view (Q2 + Q3). */
export interface SharedOwner {
  id: string
  name: string
  holdings: Array<{
    companyId: string
    companyName: string
    /** 0–1. */
    effective: number
  }>
  /** Q3. Null when no intermediate sits on paths to more than one target. */
  meetingPoint: { id: string; name: string; reach: number } | null
}

export interface ComparisonResult {
  sharedOwners: SharedOwner[]
}

/**
 * US6 only — the diagram model built by `lib/graph.ts` from an already-fetched
 * result. It carries no fact the written views do not already state, and adding
 * a field here that no written view renders is the signal FR-040 has been
 * crossed.
 */
export interface DiagramNode {
  id: string
  name: string
  kind: NodeKind
  /** Hop distance from the subject company, which is itself 0. */
  depth: number
  /** The company the page is about, or each selected company on the compare view. */
  isSubject: boolean
  /** Where a shared controller's chains meet (compare view only, from Q3). */
  isMeetingPoint?: boolean
  /** Set on a controlling person, 0–1. Absent on intermediates. */
  effective?: number
}

export interface DiagramEdge {
  id: string
  source: string
  target: string
  /** Raw 0–1 fraction, formatted once in lib/format.ts. Absent when unlabelled. */
  percent?: number
}

export interface DiagramModel {
  nodes: DiagramNode[]
  edges: DiagramEdge[]
  /** Owners whose chains were left out of the picture. Never silent (FR-047). */
  omitted: number
}
