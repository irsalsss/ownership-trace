/**
 * Domain types. Hand-written on purpose — see SCAFFOLD §1 (no ORM/OGM).
 *
 * These are the shapes the UI consumes. `lib/mappers.ts` is the only place
 * allowed to turn a raw Neo4j record into one of these. Nothing outside
 * `lib/` should ever see a driver record.
 *
 * Scaffold stubs: fields are placeholders and must be reconciled against the
 * actual query projections in `docs/wexa-ai-draft.md` §8 (Q1–Q8) as each query
 * is written. Widen or narrow them there, not at the call site.
 */

export type NodeKind = 'Person' | 'Company'

/** A single hop in an ownership chain. */
export interface PathHop {
  kind: NodeKind
  id: string
  name: string
  /** Ownership share this hop contributes, as a 0–1 fraction. */
  share: number
}

/**
 * One route from an owner down to the target company, plus the product of
 * every hop's share. The multiplication chain is the signature UI element,
 * so both the hops and the precomputed total travel together.
 */
export interface OwnershipPath {
  hops: PathHop[]
  /** Product of `hops[].share`, 0–1. */
  effective: number
}

/** A beneficial owner of a company, aggregated across all their paths. */
export interface BeneficialOwner {
  kind: NodeKind
  id: string
  name: string
  /** Sum of `paths[].effective`, 0–1. */
  effective: number
  paths: OwnershipPath[]
}

export interface Company {
  id: string
  name: string
  /** ISO-ish jurisdiction code, rendered as a badge. */
  jurisdiction: string
}

/** Search hit — deliberately thinner than `Company`. */
export interface CompanySummary {
  id: string
  name: string
  jurisdiction: string
}

export type FlagKind = 'circular-ownership' | 'shared-owner' | 'opaque-chain'

export interface Flag {
  kind: FlagKind
  /** One-sentence, human-readable statement of what was found. */
  summary: string
  /** Companies/persons implicated, for cross-linking. */
  subjects: Array<{ kind: NodeKind; id: string; name: string }>
}

/** Result of comparing two or more bidders (Q2 + Q3). */
export interface ComparisonResult {
  companies: CompanySummary[]
  sharedOwners: BeneficialOwner[]
}
