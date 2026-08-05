import { describe, expect, it } from 'vitest'
import { DIAGRAM_OWNER_BUDGET, toCompareDiagramModel, toDiagramModel } from '@/lib/graph'
import { layout } from '@/lib/graphLayout'
import type { BeneficialOwner, OwnershipPath } from '@/lib/types'

/**
 * The fourth test. `toDiagramModel` is a pure function over an already-fetched
 * result, so unlike the two query tests it needs no database and carries no
 * `skipIf` guard.
 */

const path = (
  nodes: Array<[string, string, 'Person' | 'Company']>,
  weights: number[]
): OwnershipPath => ({
  nodes: nodes.map(([id, name, kind]) => ({ id, name, kind })),
  weights,
  effective: weights.reduce((acc, w) => acc * w, 1),
})

const CASCADIA = { id: 'c-cascadia', name: 'Cascadia Infrastructure LLC' }

const chen: BeneficialOwner = {
  id: 'p-robert-chen',
  name: 'Robert Chen',
  effective: 0.399,
  pathCount: 2,
  paths: [
    path(
      [
        ['p-robert-chen', 'Robert Chen', 'Person'],
        ['c-meridian', 'Meridian Asset Group', 'Company'],
        ['c-pacific', 'Pacific Holdings LLC', 'Company'],
        ['c-cascadia', 'Cascadia Infrastructure LLC', 'Company'],
      ],
      [0.8, 0.6, 0.55]
    ),
    path(
      [
        ['p-robert-chen', 'Robert Chen', 'Person'],
        ['c-northgate', 'Northgate Equity Partners', 'Company'],
        ['c-cascadia', 'Cascadia Infrastructure LLC', 'Company'],
      ],
      [0.45, 0.3]
    ),
  ],
}

/** A second person whose chain runs through the same intermediate (FR-041). */
const kim: BeneficialOwner = {
  id: 'p-laura-kim',
  name: 'Laura Kim',
  effective: 0.066,
  pathCount: 1,
  paths: [
    path(
      [
        ['p-laura-kim', 'Laura Kim', 'Person'],
        ['c-meridian', 'Meridian Asset Group', 'Company'],
        ['c-pacific', 'Pacific Holdings LLC', 'Company'],
        ['c-cascadia', 'Cascadia Infrastructure LLC', 'Company'],
      ],
      [0.2, 0.6, 0.55]
    ),
  ],
}

describe('toDiagramModel', () => {
  it('draws an entity reached by two chains exactly once', () => {
    const model = toDiagramModel([chen, kim], CASCADIA)

    const meridian = model.nodes.filter(node => node.id === 'c-meridian')
    expect(meridian).toHaveLength(1)

    // Two people run through Meridian, so it has two arrows arriving and one
    // leaving — the junction a reader is meant to be able to point at.
    const incoming = model.edges.filter(edge => edge.target === 'c-meridian')
    expect(incoming.map(edge => edge.source).sort()).toEqual([
      'p-laura-kim',
      'p-robert-chen',
    ])
    expect(model.edges.filter(edge => edge.source === 'c-meridian')).toHaveLength(1)
  })

  it('emits one edge per weight and one node per entity', () => {
    const model = toDiagramModel([chen], CASCADIA)

    // 4 + 3 nodes across the two chains, minus the two shared endpoints.
    expect(model.nodes.map(node => node.id).sort()).toEqual([
      'c-cascadia',
      'c-meridian',
      'c-northgate',
      'c-pacific',
      'p-robert-chen',
    ])
    expect(model.edges).toHaveLength(5)

    for (const chain of chen.paths) {
      expect(chain.nodes).toHaveLength(chain.weights.length + 1)
    }
  })

  it('carries the raw fractions through, never a formatted string', () => {
    const model = toDiagramModel([chen], CASCADIA)
    const first = model.edges.find(edge => edge.id === 'p-robert-chen->c-meridian')
    expect(first?.percent).toBe(0.8)
  })

  it('marks the subject and places it at depth 0', () => {
    const model = toDiagramModel([chen], CASCADIA)
    const subject = model.nodes.find(node => node.isSubject)
    expect(subject?.id).toBe('c-cascadia')
    expect(subject?.depth).toBe(0)
    expect(model.nodes.find(node => node.id === 'p-robert-chen')?.depth).toBe(3)
  })

  it('terminates on a circular arrangement and closes the edge set', () => {
    const looped: BeneficialOwner = {
      id: 'p-elena-vasquez',
      name: 'Elena Vasquez',
      effective: 0.65,
      pathCount: 1,
      paths: [
        path(
          [
            ['p-elena-vasquez', 'Elena Vasquez', 'Person'],
            ['c-orion', 'Orion Ventures', 'Company'],
            ['c-vega', 'Vega Holdings', 'Company'],
            ['c-lyra', 'Lyra Capital', 'Company'],
            ['c-orion', 'Orion Ventures', 'Company'],
          ],
          [0.65, 0.4, 0.35, 0.3]
        ),
      ],
    }

    const model = toDiagramModel([looped], { id: 'c-orion', name: 'Orion Ventures' })
    expect(model.nodes.filter(node => node.id === 'c-orion')).toHaveLength(1)
    expect(model.edges.find(edge => edge.id === 'c-lyra->c-orion')).toBeDefined()
    expect(layout(model)).toHaveLength(model.nodes.length)
  })

  it('reports what it left out rather than truncating silently', () => {
    const many = Array.from({ length: DIAGRAM_OWNER_BUDGET + 3 }, (_, i) => ({
      ...chen,
      id: `p-${i}`,
      paths: [
        path(
          [
            [`p-${i}`, `Person ${i}`, 'Person'],
            ['c-cascadia', 'Cascadia Infrastructure LLC', 'Company'],
          ],
          [0.3]
        ),
      ],
    })) as BeneficialOwner[]

    const model = toDiagramModel(many, CASCADIA)
    expect(model.omitted).toBe(3)
    expect(toDiagramModel([chen], CASCADIA).omitted).toBe(0)
  })
})

describe('toCompareDiagramModel', () => {
  const companies = [
    { id: 'c-cascadia', name: 'Cascadia Infrastructure LLC' },
    { id: 'c-summit-ridge', name: 'Summit Ridge Builders LLC' },
    { id: 'c-delta', name: 'Delta Civil Works Inc' },
  ]

  it('draws a company that shares nothing rather than dropping it', () => {
    const model = toCompareDiagramModel(
      [
        {
          id: 'p-robert-chen',
          name: 'Robert Chen',
          holdings: [
            { companyId: 'c-cascadia', companyName: 'Cascadia', effective: 0.399 },
            { companyId: 'c-summit-ridge', companyName: 'Summit Ridge', effective: 0.2912 },
          ],
          meetingPoint: { id: 'c-meridian', name: 'Meridian Asset Group', reach: 2 },
        },
      ],
      companies
    )

    expect(model.nodes.find(node => node.id === 'c-delta')).toBeDefined()
    expect(model.edges.some(edge => edge.target === 'c-delta')).toBe(false)
    expect(model.nodes.find(node => node.id === 'c-meridian')?.isMeetingPoint).toBe(true)
  })
})

describe('layout', () => {
  it('is deterministic — same model in, same coordinates out (FR-045, SC-016)', () => {
    const model = toDiagramModel([chen, kim], CASCADIA)
    const first = layout(model)
    const second = layout(toDiagramModel([chen, kim], CASCADIA))

    expect(second.map(node => [node.id, node.x, node.y])).toEqual(
      first.map(node => [node.id, node.x, node.y])
    )
  })

  it('puts owners above the company they own', () => {
    const positioned = layout(toDiagramModel([chen], CASCADIA))
    const owner = positioned.find(node => node.id === 'p-robert-chen')!
    const subject = positioned.find(node => node.id === 'c-cascadia')!
    expect(owner.y).toBeLessThan(subject.y)
  })
})
