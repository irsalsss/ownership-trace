/**
 * Driver error → HTTP status. One place, so every route handler fails the
 * same way and the UI only has to know about three cases.
 */

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'DB_UNAVAILABLE'
  | 'INTERNAL'

export interface ApiErrorBody {
  error: ApiErrorCode
  message: string
}

const STATUS: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  RATE_LIMITED: 429,
  DB_UNAVAILABLE: 503,
  INTERNAL: 500,
}

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }

  get status(): number {
    return STATUS[this.code]
  }
}

/**
 * Thrown by `lib/neo4j.ts` when the three CognoDB variables are not all set.
 *
 * It lives here rather than beside the throw so that `toApiError` can recognise
 * it with `instanceof` without importing the driver module — `lib/errors.ts` is
 * reached by every route handler and has no other reason to pull `neo4j-driver`
 * into its module graph. The dependency runs one way: `neo4j.ts` imports the
 * error taxonomy, never the reverse.
 *
 * The class exists at all because the previous check matched on
 * `err.message.startsWith('Missing CognoDB credentials')`, which coupled a
 * status code to the wording of a sentence two files away. Rewriting that
 * sentence silently downgraded a 503 the client retries into a 500 it does not,
 * and nothing would have failed to say so.
 */
export class MissingCredentialsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MissingCredentialsError'
  }
}

/**
 * neo4j-driver tags its errors with a `code` string. The ones below mean the
 * database is unreachable or refusing work, which is a 503 the UI renders as
 * the DatabaseError state — not a 500 that reads as "your app is broken".
 *
 * See SCAFFOLD §9: CognoDB's free tier can pause when idle, so this path is
 * hit in normal operation, not just in outages.
 */
const UNAVAILABLE_CODES = new Set([
  'ServiceUnavailable',
  'SessionExpired',
  'Neo.ClientError.Security.AuthenticationRateLimit',
  'Neo.TransientError.General.DatabaseUnavailable',
  'Neo.TransientError.Transaction.DeadlockDetected',
])

function driverErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code: unknown }).code
    return typeof code === 'string' ? code : undefined
  }
  return undefined
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err

  const code = driverErrorCode(err)
  if (code && (UNAVAILABLE_CODES.has(code) || code.startsWith('Neo.TransientError'))) {
    return new ApiError('DB_UNAVAILABLE', 'The ownership database is unreachable. Try again.')
  }

  // The explicit credential guard in lib/neo4j.ts. Surface it as a 503 too —
  // from the browser's point of view the database is down, and the message is
  // safe to show because it names an environment variable, never a value.
  if (err instanceof MissingCredentialsError) {
    return new ApiError('DB_UNAVAILABLE', err.message)
  }

  return new ApiError('INTERNAL', 'Unexpected error.')
}

/** Uniform error response for route handlers. */
export function errorResponse(err: unknown): Response {
  const apiError = toApiError(err)
  if (apiError.code === 'INTERNAL') console.error(err)
  const body: ApiErrorBody = { error: apiError.code, message: apiError.message }
  return Response.json(body, { status: apiError.status })
}
