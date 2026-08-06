/**
 * US6 — dagre, behind one module.
 *
 * `components/` never imports dagre, so swapping the layout engine is a one-file
 * change. More importantly, every setting that could make the arrangement vary
 * is fixed here:
 *
 *   - `rankdir: 'TB'` — an edge runs owner → company owned, so ranking sources
 *     above targets puts owners above the companies they own and leaves the
 *     subject at the base of the picture.
 *   - fixed node dimensions, fixed separations, fixed `ranker`.
 *   - **no randomised tie-breaking, and nodes and edges are fed in a stable
 *     order.** FR-045 requires the same model to produce the same coordinates on
 *     every call, and SC-016 makes that a test: two loads of the same company at
 *     the same threshold must lay out identically. A physics simulation cannot
 *     satisfy that, which is why the three force-directed libraries were passed
 *     over on the requirement rather than on a rule (R24).
 */

import dagre from '@dagrejs/dagre'
import type { DiagramModel, DiagramNode } from '@/lib/types'

export const NODE_WIDTH = 190
export const NODE_HEIGHT = 56

export interface PositionedNode extends DiagramNode {
  x: number
  y: number
}

export function layout(model: DiagramModel): PositionedNode[] {
  const graph = new dagre.graphlib.Graph()
  graph.setGraph({
    rankdir: 'TB',
    ranker: 'longest-path',
    nodesep: 42,
    ranksep: 78,
    marginx: 16,
    marginy: 16,
  })
  graph.setDefaultEdgeLabel(() => ({}))

  // Sorted, so the input order cannot vary between renders even if the model was
  // assembled from a Map whose insertion order changed.
  const nodes = [...model.nodes].sort((a, b) => a.id.localeCompare(b.id))
  const edges = [...model.edges].sort((a, b) => a.id.localeCompare(b.id))

  for (const node of nodes) {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT })
  }

  /*
    Only edges whose endpoints both exist get laid out. `graph.setEdge` will
    happily invent a node for an id it has not seen, and an invented node has no
    width and no height, which walks NaN through dagre's arithmetic and hands
    React Flow coordinates it cannot place. One dangling edge would therefore
    corrupt the position of every node, not just its own.

    A dangling edge is unreachable from today's model builders and would be a bug
    in whoever built the model — but this runs inside a `useMemo` during render,
    under `app/error.tsx` and nothing nearer, so throwing would replace the whole
    company page over a fault in the one view that is specified to be
    supplementary and deletable (SC-018). Dropping the edge costs a line in the
    picture; the written views beside it remain the complete record either way.
    So: skip, and say so where a developer will see it.
  */
  const known = new Set(nodes.map(node => node.id))
  const drawable = edges.filter(edge => known.has(edge.source) && known.has(edge.target))

  if (process.env.NODE_ENV !== 'production' && drawable.length !== edges.length) {
    for (const edge of edges) {
      if (!known.has(edge.source) || !known.has(edge.target)) {
        console.warn(
          `graphLayout: dropped edge ${edge.id} (${edge.source} → ${edge.target}) — ` +
            'the model does not contain both endpoints.'
        )
      }
    }
  }

  for (const edge of drawable) {
    graph.setEdge(edge.source, edge.target)
  }

  dagre.layout(graph)

  return nodes.map(node => {
    const positioned = graph.node(node.id)
    return {
      ...node,
      // dagre reports a centre; React Flow positions from the top-left corner.
      x: positioned.x - NODE_WIDTH / 2,
      y: positioned.y - NODE_HEIGHT / 2,
    }
  })
}
