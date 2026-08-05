import { afterAll, describe, expect, it } from 'vitest'
import { getDriver, read } from '@/lib/neo4j'
import { toBeneficialOwner, toSubThresholdFlag } from '@/lib/mappers'
import { Q1_BENEFICIAL_OWNERS, Q4_SUB_THRESHOLD_AGGREGATION } from '@/lib/queries'

/**
 * The two query tests. They need a seeded database, which they reach through
 * `.env.local` — `vitest.config.ts` loads it with Vite's `loadEnv`, because
 * Vitest does not read it on its own. Without that wiring these skip and the
 * suite reports green having proved nothing, which is worse than a red one
 * (research R13).
 */
const hasDatabase = Boolean(process.env.COGNODB_URI)
if (!hasDatabase) {
  console.log(
    'Skipping query tests: COGNODB_URI is not set. Copy .env.example to .env.local — see vitest.config.ts.'
  )
}

// One driver singleton serves the whole file, so it is closed once at the end —
// closing it per-describe leaves the next suite acquiring from a dead pool.
afterAll(async () => {
  if (hasDatabase) await getDriver().close()
})

describe.skipIf(!hasDatabase)('Q1 — beneficial owners (Cascadia)', () => {
  it('reports Robert Chen at 39.9% across two chains', async () => {
    const rows = await read(Q1_BENEFICIAL_OWNERS, {
      companyId: 'c-cascadia',
      threshold: 0.25,
    })
    const owners = rows.map(toBeneficialOwner)
    const chen = owners.find(owner => owner.id === 'p-robert-chen')

    expect(chen).toBeDefined()
    expect(chen!.effective).toBeCloseTo(0.399, 10)
    expect(chen!.pathCount).toBe(2)
    expect(chen!.paths).toHaveLength(2)

    // Largest chain first — the ORDER BY sits before the aggregation so that the
    // 20-chain slice keeps the chains that matter.
    const [first, second] = chen!.paths
    expect(first.effective).toBeCloseTo(0.264, 10)
    expect(second.effective).toBeCloseTo(0.135, 10)

    // nodes.length === weights.length + 1 on every chain — the invariant the
    // whole path breakdown renders against.
    for (const path of chen!.paths) {
      expect(path.nodes).toHaveLength(path.weights.length + 1)
    }

    expect(first.nodes.map(node => node.id)).toEqual([
      'p-robert-chen',
      'c-meridian',
      'c-pacific',
      'c-cascadia',
    ])
    expect(first.nodes[0].kind).toBe('Person')
    expect(first.nodes[1].kind).toBe('Company')
    expect(first.weights).toEqual([0.8, 0.6, 0.55])

    // effective is summed over every chain, not over the sliced twenty.
    const summed = chen!.paths.reduce((acc, path) => acc + path.effective, 0)
    expect(summed).toBeCloseTo(chen!.effective, 10)
  })

  it('terminates on the circular structure rather than hanging', async () => {
    const rows = await read(Q1_BENEFICIAL_OWNERS, {
      companyId: 'c-orion',
      threshold: 0.25,
    })
    expect(rows.map(toBeneficialOwner).map(owner => owner.id)).toContain(
      'p-elena-vasquez'
    )
  })
})

describe.skipIf(!hasDatabase)('Q4 — sub-threshold aggregation (Harborline)', () => {
  it('flags Diane Okafor at 27% with no single chain above 9%', async () => {
    const rows = await read(Q4_SUB_THRESHOLD_AGGREGATION, {
      companyId: 'c-harborline',
      threshold: 0.25,
    })
    const flags = rows.map(toSubThresholdFlag)
    const diane = flags.find(
      flag => flag.kind === 'sub-threshold-aggregation' && flag.personId === 'p-diane-okafor'
    )

    expect(diane).toBeDefined()
    if (diane?.kind !== 'sub-threshold-aggregation') throw new Error('wrong flag kind')
    expect(diane.total).toBeCloseTo(0.27, 10)
    expect(diane.largestSinglePath).toBeCloseTo(0.09, 10)
    expect(diane.largestSinglePath).toBeLessThan(0.25)
  })

  it('agrees with Q1 on her total — a disagreement means Q1 sliced its own arithmetic', async () => {
    const [ownerRows, flagRows] = await Promise.all([
      read(Q1_BENEFICIAL_OWNERS, { companyId: 'c-harborline', threshold: 0.25 }),
      read(Q4_SUB_THRESHOLD_AGGREGATION, { companyId: 'c-harborline', threshold: 0.25 }),
    ])

    const owner = ownerRows.map(toBeneficialOwner).find(o => o.id === 'p-diane-okafor')
    const flag = flagRows.map(toSubThresholdFlag)[0]
    if (flag?.kind !== 'sub-threshold-aggregation') throw new Error('wrong flag kind')

    expect(owner!.effective).toBeCloseTo(flag.total, 10)
    expect(owner!.pathCount).toBe(3)
  })

  it('drops the flag once every chain clears the line on its own', async () => {
    const rows = await read(Q4_SUB_THRESHOLD_AGGREGATION, {
      companyId: 'c-harborline',
      threshold: 0.05,
    })
    expect(rows).toHaveLength(0)
  })
})
