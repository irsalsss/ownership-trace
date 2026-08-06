import { screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NotFoundState } from '@/components/states/NotFoundState'
import { BIDDERS } from '@/lib/bidders'
import type { CompanySummary } from '@/lib/types'
import { renderWithQuery } from '@/test/renderWithQuery'

function respondWith(body: CompanySummary[]) {
  return vi.fn(
    async () =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('NotFoundState', () => {
  it('names the id that was not found, so the reader can see the typo', () => {
    vi.stubGlobal('fetch', respondWith([]))
    renderWithQuery(<NotFoundState id="c-summit-rigde" />)

    expect(screen.getByRole('heading', { name: 'No such company' })).toBeInTheDocument()
    expect(screen.getByText('c-summit-rigde')).toBeInTheDocument()
  })

  /**
   * R7: the id is turned into a search fragment — `c-summit-ridge` → `summit` —
   * so a near miss produces suggestions rather than a dead end. Q7 is never
   * called with a fragment it would reject.
   */
  it('searches on the longest segment of the id, prefix stripped', async () => {
    const fetchSpy = respondWith([])
    vi.stubGlobal('fetch', fetchSpy)
    renderWithQuery(<NotFoundState id="c-summit-ridge" />)

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledWith('/api/companies?q=summit'))
  })

  it('offers the closest matches when the search finds any', async () => {
    vi.stubGlobal(
      'fetch',
      respondWith([
        { id: 'c-summit-ridge', name: 'Summit Ridge Builders LLC', jurisdiction: 'NV', isBidder: true },
      ]),
    )
    renderWithQuery(<NotFoundState id="c-summit-rigde" />)

    const link = await screen.findByRole('link', { name: /Summit Ridge Builders LLC/ })
    expect(link).toHaveAttribute('href', '/company/c-summit-ridge')
  })

  it('caps the suggestions at five so the dead end does not become a second list', async () => {
    vi.stubGlobal(
      'fetch',
      respondWith(
        Array.from({ length: 12 }, (_, i) => ({
          id: `c-summit-${i}`,
          name: `Summit ${i} Ltd`,
          jurisdiction: 'NV',
          isBidder: false,
        })),
      ),
    )
    renderWithQuery(<NotFoundState id="c-summit-x" />)

    await screen.findByRole('link', { name: /Summit 0 Ltd/ })
    expect(screen.getAllByRole('link', { name: /Summit \d+ Ltd/ })).toHaveLength(5)
  })

  it('omits the suggestion section entirely when nothing matched', async () => {
    vi.stubGlobal('fetch', respondWith([]))
    renderWithQuery(<NotFoundState id="c-zzz" />)

    await waitFor(() =>
      expect(screen.queryByText(/Closest matches/)).not.toBeInTheDocument(),
    )
  })

  /**
   * Whatever else happens, the reader is left with somewhere to go — the four
   * bidders are always offered.
   */
  it('always offers the four bidders as a way out', async () => {
    vi.stubGlobal('fetch', respondWith([]))
    renderWithQuery(<NotFoundState id="c-zzz" />)

    for (const bidder of BIDDERS) {
      expect(
        await screen.findByRole('link', { name: new RegExp(bidder.name) }),
      ).toHaveAttribute('href', `/company/${bidder.id}`)
    }
  })

  it('issues no search when the id leaves no usable fragment', async () => {
    const fetchSpy = respondWith([])
    vi.stubGlobal('fetch', fetchSpy)
    renderWithQuery(<NotFoundState id="c-x" />)

    await screen.findByRole('heading', { name: 'No such company' })
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
