import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  describeFetchError,
  fetcher,
  FetchError,
  postFetcher,
  queryClientConfig,
} from '@/lib/query'

/** The retry policy as the QueryClient will actually call it. */
const queries = queryClientConfig.defaultOptions?.queries
const retry = queries?.retry as (count: number, error: Error) => boolean
const retryDelay = queries?.retryDelay as (attemptIndex: number, error: Error) => number

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetcher', () => {
  it('returns the parsed body on a 200', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(200, [{ id: 'c-delta' }])))
    await expect(fetcher('/api/companies?q=de')).resolves.toEqual([{ id: 'c-delta' }])
  })

  it('throws a FetchError carrying the status and the server sentence', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(400, { error: 'BAD_REQUEST', message: 'threshold must be a number between 0 and 1' }),
      ),
    )
    await expect(fetcher('/api/x')).rejects.toMatchObject({
      name: 'FetchError',
      status: 400,
      message: 'threshold must be a number between 0 and 1',
    })
  })

  it('still produces a usable FetchError when the body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>502</html>', { status: 502 })))
    await expect(fetcher('/api/x')).rejects.toMatchObject({
      status: 502,
      message: 'The request failed.',
    })
  })
})

describe('postFetcher', () => {
  it('sends JSON and returns the parsed body', async () => {
    const spy = vi.fn(async () => jsonResponse(200, { sharedOwners: [] }))
    vi.stubGlobal('fetch', spy)

    await expect(postFetcher('/api/compare', { companyIds: ['c-delta'] })).resolves.toEqual({
      sharedOwners: [],
    })

    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/compare')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'content-type': 'application/json' })
    expect(init.body).toBe('{"companyIds":["c-delta"]}')
  })

  it('fails the same way the GET fetcher does', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(503, { error: 'DB_UNAVAILABLE', message: 'unreachable' })),
    )
    await expect(postFetcher('/api/compare', {})).rejects.toBeInstanceOf(FetchError)
  })
})

describe('describeFetchError', () => {
  it('offers a retry on the 503 the paused free tier produces', () => {
    expect(describeFetchError(new FetchError(503, 'unreachable'))).toEqual({
      title: 'Could not reach the database',
      message:
        'The ownership database is unreachable. It pauses when idle, so this usually clears on a second try.',
      canRetry: true,
    })
  })

  it('treats a network failure with no status as unreachable too', () => {
    expect(describeFetchError(new TypeError('Failed to fetch')).canRetry).toBe(true)
  })

  /**
   * A 400 is the reader's request, not an outage. Offering "try again" would be
   * offering a cure for a problem they do not have, so the retry is withheld and
   * the server's own sentence is shown instead of the database copy.
   */
  it('shows the server sentence for a 400 and offers no retry', () => {
    expect(describeFetchError(new FetchError(400, 'threshold must be a number between 0 and 1'))).toEqual({
      title: 'That request could not be answered',
      message: 'threshold must be a number between 0 and 1',
      canRetry: false,
    })
  })

  /**
   * A 429 is neither an outage nor a malformed request, and it used to fall into
   * the catch-all that tells the reader "the request failed for a reason the app
   * did not expect". It has a definite cause and a definite cure, and the
   * server's own sentence carries the wait, so that is what gets shown.
   */
  it('shows the wait for a 429 and offers the reader a retry', () => {
    expect(
      describeFetchError(new FetchError(429, 'Too many requests. Try again in about 12 seconds.')),
    ).toEqual({
      title: 'Too many requests',
      message: 'Too many requests. Try again in about 12 seconds.',
      canRetry: true,
    })
  })

  it('gives a 404 its own copy rather than reporting the database as down', () => {
    const described = describeFetchError(new FetchError(404, 'no such company'))
    expect(described.title).toBe('Something went wrong')
    expect(described.canRetry).toBe(true)
  })
})

describe('the retry policy (R9)', () => {
  it('retries a 503 exactly three times, then gives up', () => {
    const err = new FetchError(503, 'unreachable')
    expect(retry(1, err)).toBe(true)
    expect(retry(2, err)).toBe(true)
    expect(retry(3, err)).toBe(true)
    expect(retry(4, err)).toBe(false)
  })

  it.each([400, 404, 500])('never retries a %i', status => {
    expect(retry(1, new FetchError(status, 'nope'))).toBe(false)
  })

  /**
   * Its own test rather than another row in the table above, because this one is
   * a rule and not a default. Retrying a rate limit automatically spends three
   * more of the budget that was just exhausted and pushes the reset further out
   * — the client would be generating exactly the traffic `lib/rateLimit.ts`
   * exists to stop. The reader still gets a button (`describeFetchError`); the
   * query client does not get a timer.
   */
  it('never retries a 429 — a client that retries its own rate limit makes it worse', () => {
    expect(retry(1, new FetchError(429, 'Too many requests.'))).toBe(false)
  })

  /**
   * A mistyped company id must reach NotFoundState at once. Retrying an error
   * that has no status is how it instead takes fourteen seconds to appear.
   */
  it('gives up on an error thrown before a status exists', () => {
    expect(retry(1, new TypeError('Failed to fetch'))).toBe(false)
  })

  it('backs off 2s / 4s / 8s', () => {
    const err = new FetchError(503, 'unreachable')
    expect(retryDelay(0, err)).toBe(2_000)
    expect(retryDelay(1, err)).toBe(4_000)
    expect(retryDelay(2, err)).toBe(8_000)
  })

  it('holds the last delay rather than returning undefined past the table', () => {
    expect(retryDelay(9, new FetchError(503, 'unreachable'))).toBe(8_000)
  })

  it('does not refetch on window focus — the seeded graph never changes underneath the reader', () => {
    expect(queries?.refetchOnWindowFocus).toBe(false)
  })
})
