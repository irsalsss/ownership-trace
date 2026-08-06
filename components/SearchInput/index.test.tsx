import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SearchInput } from '@/components/SearchInput'
import { QUERY_LIMITS } from '@/lib/limits'
import type { CompanySummary } from '@/lib/types'
import { renderWithQuery } from '@/test/renderWithQuery'

function hit(overrides: Partial<CompanySummary> = {}): CompanySummary {
  return {
    id: 'c-cascadia',
    name: 'Cascadia Infrastructure LLC',
    jurisdiction: 'DE',
    isBidder: true,
    ...overrides,
  }
}

function respondWith(status: number, body: unknown) {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('SearchInput', () => {
  it('names the box for a screen reader, not by placeholder alone', () => {
    renderWithQuery(<SearchInput />)
    expect(
      screen.getByRole('searchbox', { name: 'Search companies by name' }),
    ).toBeInTheDocument()
  })

  /**
   * Q7 is never called with a fragment it would reject. One character issues no
   * request at all, so the endpoint is not asked a question it cannot answer.
   */
  it('issues no request for a single character', async () => {
    const fetchSpy = respondWith(200, [])
    vi.stubGlobal('fetch', fetchSpy)
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'c')

    await new Promise(resolve => setTimeout(resolve, 400))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('searches once the fragment is two characters', async () => {
    const fetchSpy = respondWith(200, [hit()])
    vi.stubGlobal('fetch', fetchSpy)
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'ca')

    expect(await screen.findByText('Cascadia Infrastructure LLC')).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledWith('/api/companies?q=ca')
  })

  /**
   * The debounce throttles *network* calls, not renders. Six keystrokes must not
   * become six requests against a 0.5 vCPU instance.
   */
  it('debounces, so a burst of typing is one request', async () => {
    const fetchSpy = respondWith(200, [hit()])
    vi.stubGlobal('fetch', fetchSpy)
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'cascad')

    await screen.findByText('Cascadia Infrastructure LLC')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy).toHaveBeenCalledWith('/api/companies?q=cascad')
  })

  it('escapes the fragment rather than pasting it into the url', async () => {
    const fetchSpy = respondWith(200, [])
    vi.stubGlobal('fetch', fetchSpy)
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'a&b')

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith('/api/companies?q=a%26b'))
  })

  it('marks a bidder in the results', async () => {
    vi.stubGlobal('fetch', respondWith(200, [hit(), hit({ id: 'c-other', name: 'Other Ltd', isBidder: false })]))
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'ca')

    expect(await screen.findByText('Bidder')).toBeInTheDocument()
    expect(screen.getAllByText('Bidder')).toHaveLength(1)
  })

  /**
   * A result is a link, not a button that calls `router.push`. The href is the
   * whole point: without it cmd-click, middle-click, "open in new tab" and the
   * status-bar URL preview all silently do nothing, and the row would be the
   * only navigation in the app that behaves that way.
   */
  it('offers each result as a real link to the company by id', async () => {
    vi.stubGlobal('fetch', respondWith(200, [hit()]))
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'ca')

    expect(
      await screen.findByRole('link', { name: /Cascadia Infrastructure LLC/ }),
    ).toHaveAttribute('href', '/company/c-cascadia')
  })

  it('names the empty result after what was actually searched for', async () => {
    vi.stubGlobal('fetch', respondWith(200, []))
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'zzz')

    expect(await screen.findByText(/No company matches/)).toHaveTextContent(
      'No company matches “zzz”',
    )
  })

  it('shows the database state and offers a retry on a 503', async () => {
    vi.stubGlobal('fetch', respondWith(503, { error: 'DB_UNAVAILABLE', message: 'unreachable' }))
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'ca')

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not reach the database')
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  /** FR-009: a truncated list is never presented as a complete one. */
  it('discloses the cap when the result comes back at exactly the limit', async () => {
    const full = Array.from({ length: QUERY_LIMITS.SEARCH }, (_, i) =>
      hit({ id: `c-${i}`, name: `Company ${i}`, isBidder: false }),
    )
    vi.stubGlobal('fetch', respondWith(200, full))
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'co')

    expect(
      await screen.findByText(/Showing the first 20 matches\./),
    ).toBeInTheDocument()
  })

  it('says nothing about a cap on a short result', async () => {
    vi.stubGlobal('fetch', respondWith(200, [hit()]))
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'ca')

    await screen.findByText('Cascadia Infrastructure LLC')
    expect(screen.queryByText(/Showing the first/)).not.toBeInTheDocument()
  })

  /**
   * The visible list is silent to a screen reader: results appear, vanish and
   * are replaced with nothing announcing any of it. The live region states the
   * outcome in words. It is deliberately worded differently from the visible
   * copy, so these assertions are also what stops the two drifting into the
   * same sentence read twice.
   */
  describe('the live region', () => {
    it('says nothing before a search has run', () => {
      renderWithQuery(<SearchInput />)
      expect(screen.getByRole('status')).toHaveTextContent('')
    })

    it('announces how many companies matched, and what was searched for', async () => {
      vi.stubGlobal(
        'fetch',
        respondWith(200, [hit(), hit({ id: 'c-other', name: 'Other Ltd', isBidder: false })]),
      )
      renderWithQuery(<SearchInput />)

      await userEvent.type(screen.getByRole('searchbox'), 'ca')

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          '2 companies matched “ca”.',
        ),
      )
    })

    it('says "company" for a single match', async () => {
      vi.stubGlobal('fetch', respondWith(200, [hit()]))
      renderWithQuery(<SearchInput />)

      await userEvent.type(screen.getByRole('searchbox'), 'ca')

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          '1 company matched “ca”.',
        ),
      )
    })

    it('announces a miss rather than leaving the reader with silence', async () => {
      vi.stubGlobal('fetch', respondWith(200, []))
      renderWithQuery(<SearchInput />)

      await userEvent.type(screen.getByRole('searchbox'), 'zzz')

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent('Nothing matched “zzz”.'),
      )
    })

    /** FR-009 reaches the live region too, not only the visible caption. */
    it('discloses the cap in the announcement when the result came back full', async () => {
      const full = Array.from({ length: QUERY_LIMITS.SEARCH }, (_, i) =>
        hit({ id: `c-${i}`, name: `Company ${i}`, isBidder: false }),
      )
      vi.stubGlobal('fetch', respondWith(200, full))
      renderWithQuery(<SearchInput />)

      await userEvent.type(screen.getByRole('searchbox'), 'co')

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          `${QUERY_LIMITS.SEARCH} companies matched “co”, the most this list shows.`,
        ),
      )
    })

    it('announces a failed request, which the visible alert alone would not', async () => {
      vi.stubGlobal(
        'fetch',
        respondWith(503, { error: 'DB_UNAVAILABLE', message: 'unreachable' }),
      )
      renderWithQuery(<SearchInput />)

      await userEvent.type(screen.getByRole('searchbox'), 'ca')

      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent(
          'The search could not run. The database did not answer.',
        ),
      )
    })
  })

  describe('the clear button', () => {
    it('is absent until something has been typed', () => {
      renderWithQuery(<SearchInput />)
      expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()
    })

    it('empties the box and takes the results with it', async () => {
      vi.stubGlobal('fetch', respondWith(200, [hit()]))
      renderWithQuery(<SearchInput />)

      const box = screen.getByRole('searchbox')
      await userEvent.type(box, 'ca')
      await screen.findByText('Cascadia Infrastructure LLC')

      await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))

      expect(box).toHaveValue('')
      await waitFor(() =>
        expect(screen.queryByText('Cascadia Infrastructure LLC')).not.toBeInTheDocument(),
      )
    })
  })
})
