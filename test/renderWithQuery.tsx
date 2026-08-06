/**
 * The render helper for the two components that fetch.
 *
 * It sits outside `components/` because it is not a component and must not be
 * picked up by the `components/**\/*.test.tsx` glob, and outside `lib/` because
 * `lib/` is the half of the repo the Node-environment project can reach — a file
 * that imports Testing Library is not.
 *
 * The client here is deliberately *not* `queryClientConfig`. The real config
 * retries a 503 three times at 2s / 4s / 8s (R9), which is right in a browser and
 * is fourteen seconds of dead air in a test. The retry policy is proved directly
 * in `lib/query.test.ts`, against the exported config, so nothing is lost by
 * turning it off here.
 */

import type { ReactElement, ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, gcTime: 0 },
    },
  })
}

export function renderWithQuery(ui: ReactElement) {
  const client = createTestQueryClient()

  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }

  return { client, ...render(ui, { wrapper: Wrapper }) }
}

/** A `fetch` stub that answers one url pattern and 404s everything else. */
export function stubJsonFetch(
  handler: (url: string) => unknown | Promise<unknown>,
): (input: RequestInfo | URL) => Promise<Response> {
  return async input => {
    const body = await handler(String(input))
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }
}
