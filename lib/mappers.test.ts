/**
 * The mappers are shape assertions, and these tests hold them to that.
 *
 * None of them may filter, sort or compute — Q1 builds its nested maps in Cypher
 * and Q8 drops its empty `OPTIONAL MATCH` rows in Cypher precisely so this file
 * has no exception (research R19). A `.filter()` appearing in `lib/mappers.ts` is
 * the signal that a query stopped doing its job, so the tests below feed in rows
 * in a deliberately unhelpful order and assert that order survives.
 */

import { describe, expect, it } from 'vitest'
import {
  toBeneficialOwner,
  toCircularFlag,
  toCompany,
  toCompanySummary,
  toDormantShareholderFlag,
  toMeetingPoint,
  toSharedOwner,
  toSubThresholdFlag,
} from '@/lib/mappers'

describe('toBeneficialOwner', () => {
  const row = {
    id: 'p-nadia',
    name: 'Nadia Or',
    effective: 0.399,
    pathCount: 7,
    paths: [
      {
        nodes: [
          { id: 'p-nadia', name: 'Nadia Or', kind: 'Person' },
          { id: 'c-meridian', name: 'Meridian Holdings', kind: 'Company' },
          { id: 'c-cascadia', name: 'Cascadia Infrastructure LLC', kind: 'Company' },
        ],
        weights: [0.6, 0.45],
        percent: 0.27,
      },
    ],
  }

  it('carries the nested chain through with n+1 nodes and n weights', () => {
    const owner = toBeneficialOwner(row)
    expect(owner.paths).toHaveLength(1)
    expect(owner.paths[0].nodes).toHaveLength(owner.paths[0].weights.length + 1)
  })

  it('renames the row\'s `percent` to the domain\'s `effective`', () => {
    expect(toBeneficialOwner(row).paths[0].effective).toBe(0.27)
  })

  /**
   * `pathCount` is what the row says, never `paths.length`. Q1 caps the chains it
   * carries at twenty, largest-first, so the two diverge exactly when the number
   * matters most — and the owner row prints `pathCount`.
   */
  it('keeps pathCount independent of how many chains were carried', () => {
    const owner = toBeneficialOwner(row)
    expect(owner.pathCount).toBe(7)
    expect(owner.paths).toHaveLength(1)
  })

  it('keeps shares as 0–1 fractions, never percentages', () => {
    const owner = toBeneficialOwner(row)
    expect(owner.effective).toBeLessThanOrEqual(1)
    expect(owner.paths[0].weights).toEqual([0.6, 0.45])
  })

  it('does not sort or drop chains — Q1 already ordered them', () => {
    const unordered = {
      ...row,
      paths: [
        { nodes: [{ id: 'a', name: 'A', kind: 'Person' }], weights: [], percent: 0.01 },
        { ...row.paths[0], percent: 0.27 },
      ],
    }
    expect(toBeneficialOwner(unordered).paths.map(p => p.effective)).toEqual([0.01, 0.27])
  })
})

describe('toCompany', () => {
  const row = {
    id: 'c-cascadia',
    name: 'Cascadia Infrastructure LLC',
    jurisdiction: 'KY',
    jurisdictionName: 'Cayman Islands',
    isOffshore: true,
    incorporated: 2014,
    status: 'active',
    isBidder: true,
    directors: [{ name: 'R. Vance', role: 'Director' }],
    shareholders: [{ name: 'Meridian Holdings', percent: 0.45, kind: 'Company' }],
  }

  it('maps the whole record, jurisdiction name included (R17)', () => {
    expect(toCompany(row)).toEqual({
      id: 'c-cascadia',
      name: 'Cascadia Infrastructure LLC',
      jurisdiction: 'KY',
      jurisdictionName: 'Cayman Islands',
      isOffshore: true,
      incorporated: 2014,
      status: 'active',
      isBidder: true,
      directors: [{ name: 'R. Vance', role: 'Director' }],
      shareholders: [{ name: 'Meridian Holdings', percent: 0.45, kind: 'Company' }],
    })
  })

  it('normalises an absent jurisdiction name to null, not undefined', () => {
    expect(toCompany({ ...row, jurisdictionName: null }).jurisdictionName).toBeNull()
    expect(toCompany({ ...row, jurisdictionName: undefined }).jurisdictionName).toBeNull()
  })

  /**
   * A company with no board and no recorded shareholding is a real record, not a
   * failure. Q8 drops the empty OPTIONAL MATCH rows itself, so what arrives here
   * is an empty array and the mapper must pass it through as one.
   */
  it('passes empty director and shareholder lists through', () => {
    const bare = toCompany({ ...row, directors: [], shareholders: [] })
    expect(bare.directors).toEqual([])
    expect(bare.shareholders).toEqual([])
  })

  it('leaves integers as plain numbers — disableLosslessIntegers is on', () => {
    expect(toCompany(row).incorporated).toBe(2014)
    expect(typeof toCompany(row).incorporated).toBe('number')
  })
})

describe('toCompanySummary', () => {
  it('carries the four fields the search list renders', () => {
    expect(
      toCompanySummary({
        id: 'c-delta',
        name: 'Delta Civil Works Inc',
        jurisdiction: 'OR',
        isBidder: true,
      }),
    ).toEqual({
      id: 'c-delta',
      name: 'Delta Civil Works Inc',
      jurisdiction: 'OR',
      isBidder: true,
    })
  })

  it('keeps a false isBidder false rather than dropping it', () => {
    expect(
      toCompanySummary({ id: 'c-x', name: 'X', jurisdiction: 'DE', isBidder: false }).isBidder,
    ).toBe(false)
  })
})

describe('toSharedOwner and toMeetingPoint', () => {
  const row = {
    id: 'p-nadia',
    name: 'Nadia Or',
    holdings: [
      { companyId: 'c-cascadia', companyName: 'Cascadia Infrastructure LLC', effective: 0.399 },
      { companyId: 'c-summit-ridge', companyName: 'Summit Ridge Builders LLC', effective: 0.31 },
    ],
  }

  /**
   * `meetingPoint` starts null because it comes from a different query. The route
   * runs one Q3 per Q2 row and merges the result; the mapper inventing a value
   * here would hide a compare handler that forgot to.
   */
  it('leaves meetingPoint null for the route to fill from Q3', () => {
    expect(toSharedOwner(row).meetingPoint).toBeNull()
  })

  it('carries every holding in the order Q2 returned them', () => {
    expect(toSharedOwner(row).holdings.map(h => h.companyId)).toEqual([
      'c-cascadia',
      'c-summit-ridge',
    ])
  })

  it('maps the Q3 meeting point on its own', () => {
    expect(toMeetingPoint({ id: 'c-meridian', name: 'Meridian Holdings', reach: 2 })).toEqual({
      id: 'c-meridian',
      name: 'Meridian Holdings',
      reach: 2,
    })
  })
})

describe('the three flag mappers', () => {
  it('tags the sub-threshold variant and keeps both figures', () => {
    expect(
      toSubThresholdFlag({
        personId: 'p-nadia',
        name: 'Nadia Or',
        total: 0.27,
        largestSinglePath: 0.11,
      }),
    ).toEqual({
      kind: 'sub-threshold-aggregation',
      personId: 'p-nadia',
      name: 'Nadia Or',
      total: 0.27,
      largestSinglePath: 0.11,
    })
  })

  /**
   * Q5 returns `cycle` and `cycleIds` positionally aligned. Zipping, trimming or
   * re-ordering them here would be a mapper that had started computing — and the
   * panel links `cycleIds[i]` while rendering `cycle[i]`, so a shift would send
   * every name to the wrong company.
   */
  it('passes the cycle and its ids through positionally aligned', () => {
    const flag = toCircularFlag({
      cycle: ['Alpha Ltd', 'Beta Ltd', 'Gamma Ltd'],
      cycleIds: ['c-alpha', 'c-beta', 'c-gamma'],
    })
    expect(flag).toEqual({
      kind: 'circular-ownership',
      cycle: ['Alpha Ltd', 'Beta Ltd', 'Gamma Ltd'],
      cycleIds: ['c-alpha', 'c-beta', 'c-gamma'],
    })
    if (flag.kind === 'circular-ownership') {
      expect(flag.cycle).toHaveLength(flag.cycleIds.length)
    }
  })

  it('tags the dormant variant with the facts that justify it', () => {
    expect(
      toDormantShareholderFlag({
        companyId: 'c-shell',
        name: 'Shell Nominees Ltd',
        jurisdiction: 'KY',
        incorporated: 2011,
      }),
    ).toEqual({
      kind: 'dormant-shareholder',
      companyId: 'c-shell',
      name: 'Shell Nominees Ltd',
      jurisdiction: 'KY',
      incorporated: 2011,
    })
  })
})
