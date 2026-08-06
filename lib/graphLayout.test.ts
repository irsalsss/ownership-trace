import { afterEach, describe, expect, it, vi } from 'vitest'
import { layout, NODE_HEIGHT, NODE_WIDTH } from '@/lib/graphLayout'
import type { DiagramModel } from '@/lib/types'

function model(overrides: Partial<DiagramModel> = {}): DiagramModel {
  return {
    nodes: [
      { id: 'p-nadia', name: 'Nadia Or', kind: 'Person', depth: 2, isSubject: false },
      { id: 'c-meridian', name: 'Meridian Holdings', kind: 'Company', depth: 1, isSubject: false },
      { id: 'c-cascadia', name: 'Cascadia', kind: 'Company', depth: 0, isSubject: true },
    ],
    edges: [
      { id: 'e-nadia-meridian', source: 'p-nadia', target: 'c-meridian', percent: 0.6 },
      { id: 'e-meridian-cascadia', source: 'c-meridian', target: 'c-cascadia', percent: 0.45 },
    ],
    omitted: 0,
    ...overrides,
  }
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('layout', () => {
  it('positions every node the model declares', () => {
    const positioned = layout(model())
    expect(positioned.map(n => n.id).sort()).toEqual([
      'c-cascadia',
      'c-meridian',
      'p-nadia',
    ])
    for (const node of positioned) {
      expect(Number.isFinite(node.x)).toBe(true)
      expect(Number.isFinite(node.y)).toBe(true)
    }
  })

  it('carries the model fields through rather than replacing the node', () => {
    const subject = layout(model()).find(n => n.id === 'c-cascadia')
    expect(subject).toMatchObject({ name: 'Cascadia', kind: 'Company', depth: 0, isSubject: true })
  })

  /**
   * FR-045 and SC-016: two loads of the same company at the same threshold must
   * lay out identically. Feeding the same nodes in a different order is the case
   * a `Map` whose insertion order changed would produce, and the sort inside
   * `layout` is what absorbs it.
   */
  it('is deterministic even when the model arrives in a different order', () => {
    const forward = model()
    const shuffled: DiagramModel = {
      ...forward,
      nodes: [...forward.nodes].reverse(),
      edges: [...forward.edges].reverse(),
    }
    expect(layout(shuffled)).toEqual(layout(forward))
  })

  it('reports the top-left corner React Flow places from, not dagre\'s centre', () => {
    const [first] = layout({
      nodes: [{ id: 'only', name: 'Only', kind: 'Company', depth: 0, isSubject: true }],
      edges: [],
      omitted: 0,
    })
    // marginx / marginy are 16, so a lone node's centre is 16 + half its size.
    expect(first.x).toBe(16)
    expect(first.y).toBe(16)
  })

  it('ranks owners above the companies they own', () => {
    const positioned = layout(model())
    const y = Object.fromEntries(positioned.map(n => [n.id, n.y]))
    expect(y['p-nadia']).toBeLessThan(y['c-meridian'])
    expect(y['c-meridian']).toBeLessThan(y['c-cascadia'])
  })

  /**
   * `graph.setEdge` invents a node for an id it has not seen, and an invented
   * node has no width or height — which walks NaN through dagre and corrupts the
   * position of *every* node, not just its own. This runs inside a `useMemo`
   * during render with nothing nearer than `app/error.tsx`, so the edge is
   * dropped rather than thrown on: the supplementary picture loses a line, the
   * written views beside it stay the complete record (SC-018).
   */
  it('drops a dangling edge instead of walking NaN through every coordinate', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const positioned = layout(
      model({
        edges: [
          { id: 'e-good', source: 'p-nadia', target: 'c-meridian' },
          { id: 'e-dangling', source: 'p-nadia', target: 'c-does-not-exist' },
        ],
      }),
    )
    expect(positioned).toHaveLength(3)
    for (const node of positioned) {
      expect(Number.isNaN(node.x)).toBe(false)
      expect(Number.isNaN(node.y)).toBe(false)
    }
  })

  it('names the dropped edge in development, where a developer will see it', () => {
    vi.stubEnv('NODE_ENV', 'development')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    layout(
      model({
        edges: [{ id: 'e-dangling', source: 'p-nadia', target: 'c-does-not-exist' }],
      }),
    )

    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('e-dangling')
    expect(warn.mock.calls[0][0]).toContain('c-does-not-exist')
  })

  it('stays silent in production, where the warning has no reader', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    layout(model({ edges: [{ id: 'e-dangling', source: 'p-nadia', target: 'nope' }] }))

    expect(warn).not.toHaveBeenCalled()
  })

  it('handles an empty model without throwing', () => {
    expect(layout({ nodes: [], edges: [], omitted: 0 })).toEqual([])
  })

  it('exports the dimensions the diagram nodes are drawn at', () => {
    expect(NODE_WIDTH).toBeGreaterThan(0)
    expect(NODE_HEIGHT).toBeGreaterThan(0)
  })
})
