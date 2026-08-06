import { describe, expect, it } from 'vitest'
import { cappedDisclosure, cappedKinds, flagKey, FLAG_CAPS } from '@/lib/flags'
import { QUERY_LIMITS } from '@/lib/limits'
import type { Flag } from '@/lib/types'

function subThreshold(n: number): Flag[] {
  return Array.from({ length: n }, (_, i) => ({
    kind: 'sub-threshold-aggregation',
    personId: `p-${i}`,
    name: `Person ${i}`,
    total: 0.2,
    largestSinglePath: 0.1,
  }))
}

function circular(n: number): Flag[] {
  return Array.from({ length: n }, (_, i) => ({
    kind: 'circular-ownership',
    cycle: [`Alpha ${i}`, `Beta ${i}`],
    cycleIds: [`c-alpha-${i}`, `c-beta-${i}`],
  }))
}

function dormant(n: number): Flag[] {
  return Array.from({ length: n }, (_, i) => ({
    kind: 'dormant-shareholder',
    companyId: `c-shell-${i}`,
    name: `Shell ${i}`,
    jurisdiction: 'KY',
    incorporated: 2011,
  }))
}

describe('FLAG_CAPS', () => {
  it('mirrors the LIMIT table rather than restating the numbers', () => {
    expect(FLAG_CAPS['sub-threshold-aggregation']).toBe(
      QUERY_LIMITS.SUB_THRESHOLD_FLAGS,
    )
    expect(FLAG_CAPS['circular-ownership']).toBe(QUERY_LIMITS.CIRCULAR_FLAGS)
    expect(FLAG_CAPS['dormant-shareholder']).toBe(QUERY_LIMITS.DORMANT_FLAGS)
  })
})

describe('cappedKinds', () => {
  it('reports nothing when no kind reached its own cap', () => {
    expect(cappedKinds([...subThreshold(3), ...circular(1)])).toEqual([])
  })

  it('reports a kind that came back at exactly its cap', () => {
    expect(cappedKinds(circular(QUERY_LIMITS.CIRCULAR_FLAGS))).toEqual([
      'circular-ownership',
    ])
  })

  /**
   * The regression the per-kind table exists for. A single `flags.length === 35`
   * test summed three independent LIMITs: twenty truncated sub-threshold flags
   * with no loop and no dormant shareholder came to twenty, matched nothing, and
   * the truncation went undisclosed.
   */
  it('fires on one maxed kind even when the other two returned nothing', () => {
    const flags = subThreshold(QUERY_LIMITS.SUB_THRESHOLD_FLAGS)
    expect(flags).toHaveLength(20)
    expect(cappedKinds(flags)).toEqual(['sub-threshold-aggregation'])
  })

  it('reports every kind that maxed out, not just the first', () => {
    const flags = [
      ...subThreshold(QUERY_LIMITS.SUB_THRESHOLD_FLAGS),
      ...circular(QUERY_LIMITS.CIRCULAR_FLAGS),
      ...dormant(2),
    ]
    expect(cappedKinds(flags).sort()).toEqual([
      'circular-ownership',
      'sub-threshold-aggregation',
    ])
  })
})

describe('cappedDisclosure', () => {
  it('is null when nothing was truncated, so no empty paragraph renders', () => {
    expect(cappedDisclosure(dormant(1))).toBeNull()
    expect(cappedDisclosure([])).toBeNull()
  })

  it('names the cap and the kind it applies to', () => {
    expect(cappedDisclosure(circular(QUERY_LIMITS.CIRCULAR_FLAGS))).toBe(
      'Showing the first 5 ownership loops. There may be more.',
    )
  })

  it('joins two truncated kinds into one sentence', () => {
    const flags = [
      ...subThreshold(QUERY_LIMITS.SUB_THRESHOLD_FLAGS),
      ...circular(QUERY_LIMITS.CIRCULAR_FLAGS),
    ]
    expect(cappedDisclosure(flags)).toBe(
      'Showing the first 20 owners whose holdings add up, and the first 5 ownership loops. There may be more.',
    )
  })
})

describe('flagKey', () => {
  it('keys each kind on the id it concerns, never on position', () => {
    expect(flagKey(subThreshold(1)[0])).toBe('sub-threshold-aggregation:p-0')
    expect(flagKey(circular(1)[0])).toBe(
      'circular-ownership:c-alpha-0>c-beta-0',
    )
    expect(flagKey(dormant(1)[0])).toBe('dormant-shareholder:c-shell-0')
  })

  it('is unique across a mixed set, which is what makes it usable as a React key', () => {
    const flags = [...subThreshold(4), ...circular(3), ...dormant(2)]
    expect(new Set(flags.map(flagKey)).size).toBe(flags.length)
  })

  /**
   * Two loops through the same companies in a different order are different
   * findings, and a key that collapsed them would drop one from the panel.
   */
  it('separates two cycles over the same companies in a different order', () => {
    const forward: Flag = {
      kind: 'circular-ownership',
      cycle: ['A', 'B'],
      cycleIds: ['c-a', 'c-b'],
    }
    const backward: Flag = {
      kind: 'circular-ownership',
      cycle: ['B', 'A'],
      cycleIds: ['c-b', 'c-a'],
    }
    expect(flagKey(forward)).not.toBe(flagKey(backward))
  })
})
