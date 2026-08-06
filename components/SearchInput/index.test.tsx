import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SearchInput } from '@/components/SearchInput'
import { QUERY_LIMITS } from '@/lib/limits'
import type { CompanySummary } from '@/lib/types'
import { renderWithQuery } from '@/test/renderWithQuery'

const push = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}))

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

beforeEach(() => {
  push.mockClear()
})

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

  it('navigates to the company by id when a result is chosen', async () => {
    vi.stubGlobal('fetch', respondWith(200, [hit()]))
    renderWithQuery(<SearchInput />)

    await userEvent.type(screen.getByRole('searchbox'), 'ca')
    await userEvent.click(
      await screen.findByRole('button', { name: /Cascadia Infrastructure LLC/ }),
    )

    expect(push).toHaveBeenCalledWith('/company/c-cascadia')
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
