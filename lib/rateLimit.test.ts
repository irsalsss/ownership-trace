import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/errors'
import {
  enforceCompareLimit,
  enforceReadLimit,
  resetRateLimitsForTest,
} from '@/lib/rateLimit'

/**
 * The counters are module state and the windows are measured with `Date.now()`,
 * so both have to be controlled or these tests leak into each other and into the
 * wall clock. Fake timers rather than sleeps: a window is a minute long and no
 * suite should take a minute to prove one expired.
 */
beforeEach(() => {
  resetRateLimitsForTest()
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-08-06T00:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

function request(ip?: string): Request {
  return new Request('https://ownership-trace.vercel.app/api/companies?q=de', {
    headers: ip ? { 'x-forwarded-for': ip } : {},
  })
}

/** Spend `n` requests from a budget, asserting none of them is rejected. */
function spend(n: number, enforce: (req: Request) => void, ip?: string): void {
  for (let i = 0; i < n; i++) enforce(request(ip))
}

describe('the read budget', () => {
  it('lets a reader through well past anything the UI produces by hand', () => {
    expect(() => spend(120, enforceReadLimit, '203.0.113.7')).not.toThrow()
  })

  it('rejects the request after the budget with a 429 the UI can switch on', () => {
    spend(120, enforceReadLimit, '203.0.113.7')

    try {
      enforceReadLimit(request('203.0.113.7'))
      expect.unreachable('the 121st request should have been rejected')
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError)
      expect((err as ApiError).code).toBe('RATE_LIMITED')
      expect((err as ApiError).status).toBe(429)
    }
  })

  /**
   * The sentence is the only place a caller learns how long the wait is —
   * `errorResponse` builds a body with no headers, so there is no `Retry-After`
   * for anybody to read instead.
   */
  it('says how long the wait is, because nothing else tells the caller', () => {
    spend(120, enforceReadLimit, '203.0.113.7')
    vi.advanceTimersByTime(45_000)
    expect(() => enforceReadLimit(request('203.0.113.7'))).toThrow(
      /Try again in about 15 seconds/
    )
  })
})

describe('the compare budget', () => {
  /**
   * A tenth of the read budget, because one POST is Q2 plus up to ten Q3
   * traversals. This is the endpoint the whole module exists for.
   */
  it('is tighter than the read budget, because the endpoint fans out', () => {
    expect(() => spend(12, enforceCompareLimit, '203.0.113.7')).not.toThrow()
    expect(() => enforceCompareLimit(request('203.0.113.7'))).toThrow(ApiError)
  })

  it('does not share a bucket with the read endpoints', () => {
    spend(12, enforceCompareLimit, '203.0.113.7')

    // Compare is spent for this caller; the read endpoints are untouched.
    expect(() => enforceCompareLimit(request('203.0.113.7'))).toThrow(ApiError)
    expect(() => enforceReadLimit(request('203.0.113.7'))).not.toThrow()
  })
})

describe('the window', () => {
  it('starts the count over once the window has passed', () => {
    spend(120, enforceReadLimit, '203.0.113.7')
    expect(() => enforceReadLimit(request('203.0.113.7'))).toThrow(ApiError)

    vi.advanceTimersByTime(60_001)
    expect(() => enforceReadLimit(request('203.0.113.7'))).not.toThrow()
  })

  /**
   * Fixed window, not sliding: the reset is measured from the first request of
   * the window, so a caller who paused halfway through does not have their
   * remaining budget extended by the pause.
   */
  it('does not extend the window when a caller pauses inside it', () => {
    enforceReadLimit(request('203.0.113.7'))
    vi.advanceTimersByTime(59_000)
    spend(119, enforceReadLimit, '203.0.113.7')
    expect(() => enforceReadLimit(request('203.0.113.7'))).toThrow(ApiError)

    vi.advanceTimersByTime(1_001)
    expect(() => enforceReadLimit(request('203.0.113.7'))).not.toThrow()
  })
})

describe('identifying the caller', () => {
  it('gives each x-forwarded-for its own budget', () => {
    spend(120, enforceReadLimit, '203.0.113.7')
    expect(() => enforceReadLimit(request('203.0.113.7'))).toThrow(ApiError)
    expect(() => enforceReadLimit(request('198.51.100.4'))).not.toThrow()
  })

  /**
   * Vercel appends each proxy hop, so the header is a list and the client is the
   * leftmost entry. Reading the whole string would give one caller a fresh
   * budget every time the platform routed them through a different edge node.
   */
  it('reads the client from the leftmost entry of a proxy chain', () => {
    spend(120, enforceReadLimit, '203.0.113.7, 70.41.3.18')
    expect(() => enforceReadLimit(request('203.0.113.7, 10.0.0.9'))).toThrow(ApiError)
  })

  /**
   * The `next dev` and direct-to-origin case. One shared bucket rather than an
   * unlimited one: an unidentified caller is exactly who should still be capped.
   */
  it('puts callers with no header into one shared bucket', () => {
    spend(120, enforceReadLimit)
    expect(() => enforceReadLimit(request())).toThrow(ApiError)
    // And an identified caller is unaffected by the shared bucket being spent.
    expect(() => enforceReadLimit(request('203.0.113.7'))).not.toThrow()
  })

  it('treats an empty header as no header rather than as a distinct caller', () => {
    spend(120, enforceReadLimit, '   ')
    expect(() => enforceReadLimit(request())).toThrow(ApiError)
  })
})
