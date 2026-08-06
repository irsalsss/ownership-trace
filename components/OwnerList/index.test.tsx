import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { OwnerList } from '@/components/OwnerList'
import { QUERY_LIMITS } from '@/lib/limits'
import type { BeneficialOwner } from '@/lib/types'

function owner(overrides: Partial<BeneficialOwner> = {}): BeneficialOwner {
  return {
    id: 'p-nadia',
    name: 'Nadia Or',
    effective: 0.399,
    pathCount: 2,
    paths: [
      {
        nodes: [
          { id: 'p-nadia', name: 'Nadia Or', kind: 'Person' },
          { id: 'c-meridian', name: 'Meridian Holdings', kind: 'Company' },
          { id: 'c-cascadia', name: 'Cascadia', kind: 'Company' },
        ],
        weights: [0.8, 0.3],
        effective: 0.24,
      },
      {
        nodes: [
          { id: 'p-nadia', name: 'Nadia Or', kind: 'Person' },
          { id: 'c-cascadia', name: 'Cascadia', kind: 'Company' },
        ],
        weights: [0.159],
        effective: 0.159,
      },
    ],
    ...overrides,
  }
}

const NONE: ReadonlySet<string> = new Set()

function props(overrides = {}) {
  return {
    owners: [owner()],
    threshold: 0.25,
    newlyVisibleIds: NONE,
    selectedId: null,
    onSelect: vi.fn(),
    ...overrides,
  }
}

describe('OwnerList', () => {
  it('ranks each owner with the share they ultimately control', () => {
    render(<OwnerList {...props()} />)
    expect(screen.getByText('Nadia Or')).toBeInTheDocument()
    expect(screen.getByText('39.9%')).toBeInTheDocument()
  })

  /**
   * "Reached by N chains" is `pathCount`, never `paths.length`. Q1 caps the
   * chains it carries at twenty, largest-first, so the two diverge exactly when
   * the number matters most — and the row must report the true count while
   * disclosing how many it is actually showing (FR-009).
   */
  it('reports the true chain count, and separately how many it shows', () => {
    render(
      <OwnerList {...props({ owners: [owner({ pathCount: 37 })] })} />,
    )
    expect(screen.getByText(/Reached by 37 chains, 2 shown/)).toBeInTheDocument()
  })

  it('says "chain" for one and "chains" for more', () => {
    const single = owner({ pathCount: 1, paths: [owner().paths[0]] })
    render(<OwnerList {...props({ owners: [single] })} />)
    expect(screen.getByText(/Reached by 1 chain$/)).toBeInTheDocument()
  })

  it('does not mention a cap when nothing was capped', () => {
    render(<OwnerList {...props()} />)
    expect(screen.getByText(/Reached by 2 chains$/)).toBeInTheDocument()
  })

  describe('expanding a row', () => {
    it('is collapsed by default and says so to a screen reader', () => {
      render(<OwnerList {...props()} />)
      expect(screen.getByRole('button', { name: /Nadia Or/ })).toHaveAttribute(
        'aria-expanded',
        'false',
      )
      expect(screen.queryByText(/0\.80 × 0\.30/)).not.toBeInTheDocument()
    })

    it('shows the chains when the row is the selected one', () => {
      render(<OwnerList {...props({ selectedId: 'p-nadia' })} />)
      expect(screen.getByRole('button', { name: /Nadia Or/ })).toHaveAttribute(
        'aria-expanded',
        'true',
      )
      expect(screen.getByText(/0\.80 × 0\.30 =/)).toBeInTheDocument()
      expect(screen.getByText(/^0\.16 =/)).toBeInTheDocument()
    })

    /**
     * `aria-expanded` on its own tells a screen reader that *something* opened
     * without saying what, so the trigger names the panel it discloses. The two
     * ids are distinct on purpose: `owner-<id>` is the row and is the FR-023
     * anchor, `owner-<id>-chains` is the panel.
     */
    it('names the panel it discloses, separately from the FR-023 row anchor', () => {
      render(<OwnerList {...props({ selectedId: 'p-nadia' })} />)

      const panel = screen.getByRole('group', {
        name: 'Ownership chains for Nadia Or',
      })

      expect(panel).toHaveAttribute('id', 'owner-p-nadia-chains')
      expect(screen.getByRole('button', { name: /Nadia Or/ })).toHaveAttribute(
        'aria-controls',
        'owner-p-nadia-chains',
      )
      expect(within(panel).getByText(/0\.80 × 0\.30 =/)).toBeInTheDocument()

      // …and the row anchor the flag panel links to is untouched by it.
      expect(screen.getByRole('listitem')).toHaveAttribute('id', 'owner-p-nadia')
    })

    /**
     * The chains are unmounted when the row is collapsed, so pointing
     * `aria-controls` at them then would reference an id that is not in the
     * document — an ARIA violation, and one a validator flags.
     */
    it('claims to control nothing while the row is collapsed', () => {
      render(<OwnerList {...props()} />)
      expect(
        screen.getByRole('button', { name: /Nadia Or/ }),
      ).not.toHaveAttribute('aria-controls')
    })

    /**
     * Selection lives on the page, not here — that is what makes selecting in the
     * list mark the same person in the diagram (FR-046). So the click reports
     * upward; it does not toggle local state.
     */
    it('reports the id upward when a collapsed row is clicked', async () => {
      const onSelect = vi.fn()
      render(<OwnerList {...props({ onSelect })} />)

      await userEvent.click(screen.getByRole('button', { name: /Nadia Or/ }))

      expect(onSelect).toHaveBeenCalledWith('p-nadia')
    })

    it('reports null when the already-selected row is clicked again', async () => {
      const onSelect = vi.fn()
      render(<OwnerList {...props({ selectedId: 'p-nadia', onSelect })} />)

      await userEvent.click(screen.getByRole('button', { name: /Nadia Or/ }))

      expect(onSelect).toHaveBeenCalledWith(null)
    })
  })

  /**
   * FR-023: the sub-threshold flag links to `#owner-<id>`, so the row has to
   * carry that id or the anchor lands nowhere.
   */
  it('carries the anchor id the flag panel links to', () => {
    render(<OwnerList {...props()} />)
    expect(screen.getByRole('listitem')).toHaveAttribute('id', 'owner-p-nadia')
  })

  describe('the "new at this threshold" badge', () => {
    it('is absent when the owner was visible at the baseline', () => {
      render(<OwnerList {...props()} />)
      expect(screen.queryByText('New at this threshold')).not.toBeInTheDocument()
    })

    it('marks an owner the page derived as newly visible', () => {
      render(<OwnerList {...props({ newlyVisibleIds: new Set(['p-nadia']) })} />)
      expect(screen.getByText('New at this threshold')).toBeInTheDocument()
    })
  })

  describe('the disclosure line (FR-009)', () => {
    it('gives the plain count when the result was not truncated', () => {
      render(<OwnerList {...props()} />)
      expect(screen.getByText(/^1 owner at or above 25%\./)).toBeInTheDocument()
    })

    it('says "showing the first N" when the result came back at the cap', () => {
      const owners = Array.from({ length: QUERY_LIMITS.OWNERS }, (_, i) =>
        owner({ id: `p-${i}`, name: `Person ${i}` }),
      )
      render(<OwnerList {...props({ owners })} />)
      expect(
        screen.getByText(/Showing the first 50 owners at or above 25%\./),
      ).toBeInTheDocument()
    })

    it('discloses the six-step traversal bound too', () => {
      render(<OwnerList {...props()} />)
      expect(screen.getByText(/traced up to six steps back/)).toBeInTheDocument()
    })
  })

  /**
   * The control is a disclosure, not a view switch, and every assertion here is
   * about it saying so. The old pair announced `aria-pressed` on "Written" and
   * not on "Diagram" while both were on screen at once — a state the page never
   * had. The written list is the complete record and stays put (FR-040,
   * SC-018), so the label was corrected rather than the behaviour.
   */
  describe('the diagram disclosure', () => {
    it('is absent unless the page passes a state and a handler', () => {
      render(<OwnerList {...props()} />)
      expect(
        screen.queryByRole('button', { name: /diagram/i }),
      ).not.toBeInTheDocument()
    })

    it('offers to show the diagram while it is hidden', () => {
      render(
        <OwnerList {...props({ isDiagramShown: false, onToggleDiagram: vi.fn() })} />,
      )
      expect(screen.getByRole('button', { name: 'Show diagram' })).toHaveAttribute(
        'aria-expanded',
        'false',
      )
    })

    it('offers to hide it again once it is shown', () => {
      render(
        <OwnerList {...props({ isDiagramShown: true, onToggleDiagram: vi.fn() })} />,
      )
      expect(screen.getByRole('button', { name: 'Hide diagram' })).toHaveAttribute(
        'aria-expanded',
        'true',
      )
    })

    /**
     * It never claims to be one of two mutually exclusive forms, because it is
     * not: the list below it is rendered in both states.
     */
    it('never claims a pressed state it cannot honour', () => {
      render(
        <OwnerList {...props({ isDiagramShown: false, onToggleDiagram: vi.fn() })} />,
      )
      expect(screen.getByRole('button', { name: 'Show diagram' })).not.toHaveAttribute(
        'aria-pressed',
      )
      expect(screen.getByText('Nadia Or')).toBeInTheDocument()
    })

    /**
     * FR-040 / SC-016: revealing the diagram issues no request and cannot change
     * the active threshold. Both forms read the same fetched result, so the
     * toggle is pure UI state reported upward.
     */
    it('reports the requested state without touching the data', async () => {
      const onToggleDiagram = vi.fn()
      render(
        <OwnerList {...props({ isDiagramShown: false, onToggleDiagram })} />,
      )

      await userEvent.click(screen.getByRole('button', { name: 'Show diagram' }))

      expect(onToggleDiagram).toHaveBeenCalledWith(true)
      expect(screen.getByText(/owner at or above 25%/)).toBeInTheDocument()
    })
  })
})
