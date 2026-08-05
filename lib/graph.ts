/**
 * US6 — the diagram model.
 *
 * `toDiagramModel` turns chains the page has **already fetched** into a node and
 * edge set. It issues no request, reads no new field, and states no fact the
 * written list does not already state (FR-040). If this file ever imports from
 * `lib/queries.ts` or calls `fetch`, the phase has gone wrong.
 *
 * The one piece of real logic is FR-041: an entity reached by several chains is
 * drawn **once**. Keying nodes by `PathNode.id` is what makes the shared
 * intermediate the picture is for — the junction two controlling people both run
 * through — visible as a junction rather than as two unrelated boxes.
 */

import type {
  BeneficialOwner,
  CompanySummary,
  DiagramEdge,
  DiagramModel,
  DiagramNode,
  SharedOwner,
} from '@/lib/types'

/**
 * How many owners' chains are drawn before the picture stops being readable.
 * Exceeding it is reported, never silently truncated (FR-047).
 */
export const DIAGRAM_OWNER_BUDGET = 6

export function toDiagramModel(
  owners: BeneficialOwner[],
  subject: Pick<CompanySummary, 'id' | 'name'>
): DiagramModel {
  // Highest-effective owners first, so what is dropped is what mattered least.
  // Q1 already ordered them, and re-sorting here would be this module computing.
  const drawn = owners.slice(0, DIAGRAM_OWNER_BUDGET)
  const omitted = owners.length - drawn.length

  const nodes = new Map<string, DiagramNode>()
  const edges = new Map<string, DiagramEdge>()

  nodes.set(subject.id, {
    id: subject.id,
    name: subject.name,
    kind: 'Company',
    depth: 0,
    isSubject: true,
  })

  for (const owner of drawn) {
    for (const path of owner.paths) {
      // The chain runs owner → … → subject, so depth counts back from the end.
      path.nodes.forEach((node, index) => {
        const depth = path.nodes.length - 1 - index
        const existing = nodes.get(node.id)

        // An entity on two chains can sit at two distances from the subject. The
        // deeper one wins, so an owner never renders below something it owns.
        if (!existing || depth > existing.depth) {
          nodes.set(node.id, {
            id: node.id,
            name: node.name,
            kind: node.kind,
            depth: existing?.isSubject ? 0 : depth,
            isSubject: existing?.isSubject ?? node.id === subject.id,
            effective: node.id === owner.id ? owner.effective : existing?.effective,
          })
        } else if (node.id === owner.id && existing.effective === undefined) {
          nodes.set(node.id, { ...existing, effective: owner.effective })
        }
      })

      path.weights.forEach((percent, index) => {
        const source = path.nodes[index].id
        const target = path.nodes[index + 1].id
        // Two chains crossing the same edge produce one edge, not two.
        edges.set(`${source}->${target}`, {
          id: `${source}->${target}`,
          source,
          target,
          percent,
        })
      })
    }
  }

  return { nodes: [...nodes.values()], edges: [...edges.values()], omitted }
}

/**
 * The compare view's diagram: every selected company at the base, each shared
 * controller drawn once with a route to each company it controls, and the
 * meeting point marked (US6 scenario 6).
 *
 * A company that shares nothing still gets a node — drawn as a disconnected
 * structure rather than dropped, because "this bidder is connected to nobody" is
 * a finding and an absent box says nothing at all.
 */
export function toCompareDiagramModel(
  sharedOwners: SharedOwner[],
  companies: ReadonlyArray<Pick<CompanySummary, 'id' | 'name'>>
): DiagramModel {
  const nodes = new Map<string, DiagramNode>()
  const edges = new Map<string, DiagramEdge>()

  for (const company of companies) {
    nodes.set(company.id, {
      id: company.id,
      name: company.name,
      kind: 'Company',
      depth: 0,
      isSubject: true,
    })
  }

  const drawn = sharedOwners.slice(0, DIAGRAM_OWNER_BUDGET)
  const omitted = sharedOwners.length - drawn.length

  for (const owner of drawn) {
    const meetingPoint = owner.meetingPoint
    nodes.set(owner.id, {
      id: owner.id,
      name: owner.name,
      kind: 'Person',
      depth: meetingPoint ? 2 : 1,
      isSubject: false,
    })

    if (meetingPoint) {
      nodes.set(meetingPoint.id, {
        id: meetingPoint.id,
        name: meetingPoint.name,
        kind: 'Company',
        depth: 1,
        isSubject: false,
        isMeetingPoint: true,
      })
      edges.set(`${owner.id}->${meetingPoint.id}`, {
        id: `${owner.id}->${meetingPoint.id}`,
        source: owner.id,
        target: meetingPoint.id,
      })
    }

    for (const holding of owner.holdings) {
      const source = meetingPoint ? meetingPoint.id : owner.id
      edges.set(`${source}->${holding.companyId}`, {
        id: `${source}->${holding.companyId}`,
        source,
        target: holding.companyId,
        // Labelled only on a direct route. `holding.effective` is what the
        // *person* holds in that company; hanging it on the meeting point's leg
        // would put a number on an edge it does not describe, and SC-015 asks
        // every label to match the written view exactly.
        percent: meetingPoint ? undefined : holding.effective,
      })
    }
  }

  return { nodes: [...nodes.values()], edges: [...edges.values()], omitted }
}
