'use client'

import { useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { queryClientConfig } from '@/lib/query'

/**
 * The one `QueryClient`, mounted at the root.
 *
 * It is created inside `useState` rather than at module scope on purpose: a
 * module-level client is constructed once per server process and would be shared
 * by every concurrent request, so one reader's cached company detail could be
 * streamed into another reader's HTML. Inside `useState` it is created once per
 * client, and never on the server at all.
 *
 * `children` stays a Server Component. It is passed through as a prop rather
 * than imported here, so the `'use client'` boundary this file opens does not
 * travel down into the pages.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient(queryClientConfig))

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
