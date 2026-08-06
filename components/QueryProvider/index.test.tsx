import { useQueryClient } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { QueryProvider } from '@/components/QueryProvider'
import { FetchError, queryClientConfig } from '@/lib/query'

function Probe() {
  const client = useQueryClient()
  const options = client.getDefaultOptions().queries
  const retry = options?.retry as (count: number, error: Error) => boolean

  return (
    <dl>
      <dt>retries a 503</dt>
      <dd>{String(retry(1, new FetchError(503, 'unreachable')))}</dd>
      <dt>retries a 404</dt>
      <dd>{String(retry(1, new FetchError(404, 'no such company')))}</dd>
      <dt>refetches on focus</dt>
      <dd>{String(options?.refetchOnWindowFocus)}</dd>
    </dl>
  )
}

describe('QueryProvider', () => {
  it('renders its children through', () => {
    render(
      <QueryProvider>
        <p>the page</p>
      </QueryProvider>,
    )
    expect(screen.getByText('the page')).toBeInTheDocument()
  })

  it('provides a client every descendant can reach', () => {
    render(
      <QueryProvider>
        <Probe />
      </QueryProvider>,
    )
    expect(screen.getByText('retries a 503')).toBeInTheDocument()
  })

  /**
   * The retry policy is applied once here so no hook in `api/` restates it (R9).
   * If it stopped reaching the client, every hook would silently fall back to
   * TanStack's default of three retries on *any* error — a mistyped company id
   * would take seconds to reach NotFoundState.
   */
  it('carries the 503-only retry policy down to the descendants', () => {
    render(
      <QueryProvider>
        <Probe />
      </QueryProvider>,
    )
    const values = screen.getAllByRole('definition').map(node => node.textContent)
    expect(values).toEqual(['true', 'false', 'false'])
  })

  it('applies the exported config rather than a second copy of it', () => {
    expect(queryClientConfig.defaultOptions?.queries?.refetchOnWindowFocus).toBe(false)
  })

  /**
   * The client is created inside `useState`, not at module scope. A module-level
   * client is constructed once per server process and shared by every concurrent
   * request, so one reader's cached company detail could be streamed into
   * another reader's HTML. Two mounts must therefore not share a cache.
   */
  it('gives each mount its own client, so no cache is shared between readers', () => {
    const seen: unknown[] = []

    function Capture() {
      seen.push(useQueryClient())
      return null
    }

    render(
      <QueryProvider>
        <Capture />
      </QueryProvider>,
    )
    render(
      <QueryProvider>
        <Capture />
      </QueryProvider>,
    )

    expect(seen).toHaveLength(2)
    expect(seen[0]).not.toBe(seen[1])
  })
})
