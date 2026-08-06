import { describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  errorResponse,
  MissingCredentialsError,
  toApiError,
} from '@/lib/errors'

describe('ApiError', () => {
  it('maps each code to the status the contract states', () => {
    expect(new ApiError('BAD_REQUEST', 'x').status).toBe(400)
    expect(new ApiError('NOT_FOUND', 'x').status).toBe(404)
    expect(new ApiError('RATE_LIMITED', 'x').status).toBe(429)
    expect(new ApiError('DB_UNAVAILABLE', 'x').status).toBe(503)
    expect(new ApiError('INTERNAL', 'x').status).toBe(500)
  })
})

describe('toApiError', () => {
  it('passes an ApiError through untouched', () => {
    const original = new ApiError('NOT_FOUND', 'no such company')
    expect(toApiError(original)).toBe(original)
  })

  /**
   * The path SCAFFOLD §9 is about: CognoDB's free tier pauses when idle, so this
   * runs in normal operation. It must be a 503 the client will retry, not a 500
   * that reads to the reader as "your app is broken" and is never retried.
   */
  it.each([
    'ServiceUnavailable',
    'SessionExpired',
    'Neo.ClientError.Security.AuthenticationRateLimit',
    'Neo.TransientError.General.DatabaseUnavailable',
    'Neo.TransientError.Transaction.DeadlockDetected',
  ])('turns driver code %s into a 503', code => {
    expect(toApiError(Object.assign(new Error('boom'), { code })).status).toBe(503)
  })

  it('treats any unlisted Neo.TransientError as a 503 as well', () => {
    const err = Object.assign(new Error('boom'), {
      code: 'Neo.TransientError.Something.NotSeenBefore',
    })
    expect(toApiError(err).code).toBe('DB_UNAVAILABLE')
  })

  it('does not retry a ClientError that asking again cannot fix', () => {
    const err = Object.assign(new Error('bad syntax'), {
      code: 'Neo.ClientError.Statement.SyntaxError',
    })
    expect(toApiError(err).status).toBe(500)
  })

  it('surfaces the missing-credentials guard as a 503, because the database is effectively down', () => {
    const err = new MissingCredentialsError('Missing CognoDB credentials: set COGNODB_URI')
    const mapped = toApiError(err)
    expect(mapped.code).toBe('DB_UNAVAILABLE')
    expect(mapped.message).toBe(err.message)
  })

  /**
   * The point of the class. The check used to be
   * `err.message.startsWith('Missing CognoDB credentials')`, which tied a status
   * code to the wording of a sentence in another file — reword the throw and the
   * 503 the client retries silently became a 500 it does not, with nothing
   * failing to say so. Recognition is by type now, so the sentence is free.
   */
  it('recognises the guard by type, not by the wording of its message', () => {
    const reworded = new MissingCredentialsError('COGNODB_PASSWORD is not set.')
    expect(toApiError(reworded).code).toBe('DB_UNAVAILABLE')

    // And a plain Error that merely reads like the old one is not promoted.
    const impostor = new Error('Missing CognoDB credentials. Copy .env.example.')
    expect(toApiError(impostor).code).toBe('INTERNAL')
  })

  /**
   * A budget the caller has spent, not an outage. `lib/rateLimit.ts` throws this
   * and it has to keep its own status all the way to the client, because
   * `lib/query.ts` switches on the number to decide what the reader is told.
   */
  it('passes a rate-limit rejection through as a 429', () => {
    const mapped = toApiError(new ApiError('RATE_LIMITED', 'Too many requests.'))
    expect(mapped.status).toBe(429)
    expect(mapped.code).toBe('RATE_LIMITED')
  })

  it('falls back to INTERNAL without leaking the original message', () => {
    const mapped = toApiError(new Error('connection string bolt+s://user:hunter2@host'))
    expect(mapped.code).toBe('INTERNAL')
    expect(mapped.message).toBe('Unexpected error.')
  })

  it('survives a thrown non-Error', () => {
    expect(toApiError('just a string').code).toBe('INTERNAL')
    expect(toApiError(null).code).toBe('INTERNAL')
    expect(toApiError({ code: 42 }).code).toBe('INTERNAL')
  })
})

describe('errorResponse', () => {
  it('answers with the mapped status and a code the UI can switch on', async () => {
    const res = errorResponse(
      Object.assign(new Error('down'), { code: 'ServiceUnavailable' }),
    )
    expect(res.status).toBe(503)
    await expect(res.json()).resolves.toEqual({
      error: 'DB_UNAVAILABLE',
      message: 'The ownership database is unreachable. Try again.',
    })
  })

  it('logs the original only for INTERNAL, where the message is withheld from the client', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const cause = new Error('the real reason')
      errorResponse(cause)
      expect(spy).toHaveBeenCalledWith(cause)

      spy.mockClear()
      errorResponse(new ApiError('NOT_FOUND', 'no such company'))
      expect(spy).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })
})
