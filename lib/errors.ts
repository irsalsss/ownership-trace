/**
 * Driver error → HTTP status. One place, so every route handler fails the
 * same way and the UI only has to know about three cases.
 */

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'NOT_FOUND'
  | 'DB_UNAVAILABLE'
  | 'INTERNAL'

export interface ApiErrorBody {
  error: ApiErrorCode
  message: string
}

const STATUS: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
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

  // The explicit credential guard in lib/neo4j.ts throws a plain Error. Surface
  // it as a 503 too — from the browser's point of view the database is down.
  if (err instanceof Error && err.message.startsWith('Missing CognoDB credentials')) {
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
