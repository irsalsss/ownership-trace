/**
 * The one fetcher and the one retry policy, shared by every query hook in `api/`.
 *
 * Only 503 is retried (R9). CognoDB's free tier pauses when idle, so a database
 * that is briefly unreachable is normal operation rather than an outage — but a
 * 400 or a 404 will never become a 200 by asking again, and retrying them just
 * makes the not-found state take eight seconds to appear.
 */

import type { QueryClientConfig } from '@tanstack/react-query'
import type { ApiErrorBody } from '@/lib/errors'

/** Thrown by `fetcher` so the retry policy can read the status off `error`. */
export class FetchError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message)
    this.name = 'FetchError'
  }
}

async function toFetchError(res: Response): Promise<FetchError> {
  try {
    const body = (await res.json()) as ApiErrorBody
    return new FetchError(res.status, body.message)
  } catch {
    return new FetchError(res.status, 'The request failed.')
  }
}

export async function fetcher<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw await toFetchError(res)
  return res.json() as Promise<T>
}

export async function postFetcher<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw await toFetchError(res)
  return res.json() as Promise<T>
}

/**
 * What to put on screen for a failed fetch.
 *
 * Every panel used to render "Could not reach the database" for any error, which
 * is right for the 503 the free tier produces when it pauses and wrong for
 * everything else — a 400 from a malformed request reads as an outage, and the
 * retry button offers a cure for a problem the reader does not have.
 *
 * Nothing technical crosses this boundary either way: `lib/errors.ts` has already
 * reduced the failure to a code and a human sentence server-side, and the status
 * is the only thing read here.
 */
export function describeFetchError(error: unknown): {
  title: string
  message: string
  /** False when asking again cannot change the answer, so no retry is offered. */
  canRetry: boolean
} {
  const status = error instanceof FetchError ? error.status : 0

  if (status === 503 || status === 0) {
    return {
      title: 'Could not reach the database',
      message:
        'The ownership database is unreachable. It pauses when idle, so this usually clears on a second try.',
      canRetry: true,
    }
  }

  /**
   * The endpoint's own budget (lib/rateLimit.ts), not an outage and not a bad
   * request. It clears on its own, so a retry is offered — but by the reader
   * pressing the button, never by the query client on a timer. See `retry`
   * below for why that distinction is load-bearing.
   *
   * The server's sentence is shown because it names how long the wait is, which
   * is the one useful thing anybody can say here.
   */
  if (status === 429) {
    return {
      title: 'Too many requests',
      message:
        error instanceof FetchError
          ? error.message
          : 'This browser has asked for more than the endpoint allows. Wait a moment and try again.',
      canRetry: true,
    }
  }

  if (status === 400) {
    return {
      title: 'That request could not be answered',
      message:
        error instanceof FetchError
          ? error.message
          : 'The request was rejected. Adjust the selection and try again.',
      canRetry: false,
    }
  }

  return {
    title: 'Something went wrong',
    message: 'The request failed for a reason the app did not expect. Trying again may work.',
    canRetry: true,
  }
}

const RETRY_DELAYS_MS = [2_000, 4_000, 8_000]

/**
 * 503 only, at 2s / 4s / 8s, three retries maximum.
 *
 * `failureCount` is 1 on the first failure, so `<= length` permits exactly the
 * three attempts the delay table has entries for. Everything else — 400, 404,
 * and any non-`FetchError` thrown before a status exists — gives up at once, so
 * a mistyped company id reaches `NotFoundState` immediately instead of after
 * fourteen seconds of retries.
 *
 * **429 is deliberately not on this list.** A client that automatically retries
 * its own rate limit spends three more of the budget it just exhausted, which
 * pushes the reset further out and turns a one-window pause into a self-inflicted
 * loop — the exact traffic pattern `lib/rateLimit.ts` exists to stop. The reader
 * gets a retry button for it (`describeFetchError`), because a person pressing a
 * button once is a request and a timer firing three times is the problem.
 */
function retry(failureCount: number, error: Error): boolean {
  return (
    error instanceof FetchError &&
    error.status === 503 &&
    failureCount <= RETRY_DELAYS_MS.length
  )
}

function retryDelay(attemptIndex: number): number {
  return RETRY_DELAYS_MS[attemptIndex] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1]
}

/**
 * Applied once at the root, so no hook in `api/` repeats it.
 *
 * `refetchOnWindowFocus: false` because nothing here changes underneath the
 * reader — the graph is seeded and static, and a refetch on every alt-tab is
 * traffic against a 0.5 vCPU instance in exchange for an identical answer.
 */
export const queryClientConfig: QueryClientConfig = {
  defaultOptions: {
    queries: {
      retry,
      retryDelay,
      refetchOnWindowFocus: false,
    },
  },
}
