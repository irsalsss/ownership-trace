import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/errors'
import { parseThreshold } from '@/lib/request'
import { DEFAULT_THRESHOLD, MAX_THRESHOLD, MIN_THRESHOLD } from '@/lib/threshold'

describe('parseThreshold', () => {
  it('falls back to the shared default when the param is absent', () => {
    expect(parseThreshold(null)).toBe(DEFAULT_THRESHOLD)
    expect(parseThreshold(undefined)).toBe(DEFAULT_THRESHOLD)
    expect(parseThreshold('')).toBe(DEFAULT_THRESHOLD)
  })

  it('reads a fraction, never a percentage', () => {
    expect(parseThreshold('0.25')).toBe(0.25)
    expect(parseThreshold(0.05)).toBe(0.05)
  })

  it('accepts both ends of the range the contract allows', () => {
    expect(parseThreshold('0')).toBe(0)
    expect(parseThreshold('1')).toBe(1)
  })

  /**
   * The API takes the whole [0, 1] range on purpose: the 5%–50% band (FR-012) is
   * a constraint on the slider, not on the endpoint, so the contract has one rule
   * instead of two. A request outside the band is still answered.
   */
  it('answers outside the slider band, which is a client constraint', () => {
    expect(parseThreshold('0.9')).toBe(0.9)
    expect(parseThreshold('0.01')).toBe(0.01)
  })

  it.each(['25', '-0.1', '1.5', 'abc', 'NaN', 'Infinity'])(
    'rejects %s as a 400',
    raw => {
      expect(() => parseThreshold(raw)).toThrow(ApiError)
      try {
        parseThreshold(raw)
      } catch (err) {
        expect((err as ApiError).status).toBe(400)
      }
    },
  )

  /**
   * `25` is the interesting one: a caller who sent a percentage instead of a
   * fraction gets a 400 rather than a silently empty owner list.
   */
  it('rejects a percentage rather than answering with nothing', () => {
    expect(() => parseThreshold('25')).toThrow(/between 0 and 1/)
  })
})

describe('the threshold band', () => {
  it('keeps the default inside the band the slider can reach', () => {
    expect(DEFAULT_THRESHOLD).toBeGreaterThanOrEqual(MIN_THRESHOLD)
    expect(DEFAULT_THRESHOLD).toBeLessThanOrEqual(MAX_THRESHOLD)
  })

  it('is stated in fractions, matching every other share in the codebase', () => {
    expect(MIN_THRESHOLD).toBe(0.05)
    expect(MAX_THRESHOLD).toBe(0.5)
    expect(DEFAULT_THRESHOLD).toBe(0.25)
  })
})
