import { describe, expect, it } from 'vitest'
import {
  factor,
  idToSearchFragment,
  meetsThreshold,
  multiplyShares,
  percent,
} from '@/lib/format'

describe('percent', () => {
  it('renders a 0–1 fraction as a percentage at one decimal by default', () => {
    expect(percent(0.399)).toBe('39.9%')
    expect(percent(0.264)).toBe('26.4%')
    expect(percent(0.135)).toBe('13.5%')
  })

  it('honours an explicit precision', () => {
    expect(percent(0.25, 0)).toBe('25%')
    expect(percent(0.2912, 2)).toBe('29.12%')
  })

  it('renders the chain factors as the fractions they are', () => {
    expect(factor(0.8)).toBe('0.80')
    expect(factor(0.55)).toBe('0.55')
  })
})

describe('multiplyShares', () => {
  it('reproduces the Cascadia chains to the precision the page displays', () => {
    expect(percent(multiplyShares([0.8, 0.6, 0.55]))).toBe('26.4%')
    expect(percent(multiplyShares([0.45, 0.3]))).toBe('13.5%')
  })

  it('sums to the figure shown on the owner row', () => {
    const total = multiplyShares([0.8, 0.6, 0.55]) + multiplyShares([0.45, 0.3])
    expect(percent(total)).toBe('39.9%')
  })
})

describe('meetsThreshold', () => {
  /**
   * FR-015 and SC-003: inclusion is decided on the unrounded value. An owner at
   * 24.98% displays as "25.0%" and is still below a 25% threshold — the number
   * on screen must never contradict the list the owner is or is not in, and the
   * only way to guarantee that is never to compare the rounded value.
   */
  it('excludes 24.98% from a 25% threshold even though it displays as 25.0%', () => {
    const nearlyThere = 0.2498
    expect(percent(nearlyThere)).toBe('25.0%')
    expect(meetsThreshold(nearlyThere, 0.25)).toBe(false)
  })

  it('includes a value exactly on the line', () => {
    expect(meetsThreshold(0.25, 0.25)).toBe(true)
  })

  it('includes 25.02%, which also displays as 25.0%', () => {
    const justOver = 0.2502
    expect(percent(justOver)).toBe('25.0%')
    expect(meetsThreshold(justOver, 0.25)).toBe(true)
  })
})

describe('idToSearchFragment', () => {
  it('takes the longest segment after the prefix', () => {
    expect(idToSearchFragment('c-summit-ridge')).toBe('summit')
    expect(idToSearchFragment('c-cascadia')).toBe('cascadia')
    expect(idToSearchFragment('p-robert-chen')).toBe('robert')
  })

  it('returns null when nothing usable is left', () => {
    expect(idToSearchFragment('c-a')).toBeNull()
    expect(idToSearchFragment('x')).toBeNull()
  })
})
