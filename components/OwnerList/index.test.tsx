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

  describe('the written / diagram toggle', () => {
    it('is absent unless the page passes a view and a handler', () => {
      render(<OwnerList {...props()} />)
      expect(
        screen.queryByRole('group', { name: 'How to show the owners' }),
      ).not.toBeInTheDocument()
    })

    it('marks the active form as pressed rather than by colour alone', () => {
      render(<OwnerList {...props({ view: 'written', onViewChange: vi.fn() })} />)

      const group = within(screen.getByRole('group', { name: 'How to show the owners' }))
      expect(group.getByRole('button', { name: 'Written' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      expect(group.getByRole('button', { name: 'Diagram' })).toHaveAttribute(
        'aria-pressed',
        'false',
      )
    })

    /**
     * FR-040 / SC-016: switching form issues no request and cannot change the
     * active threshold. Both forms read the same fetched result, so the toggle is
     * pure UI state reported upward.
     */
    it('reports the requested form without touching the data', async () => {
      const onViewChange = vi.fn()
      render(<OwnerList {...props({ view: 'written', onViewChange })} />)

      await userEvent.click(screen.getByRole('button', { name: 'Diagram' }))

      expect(onViewChange).toHaveBeenCalledWith('diagram')
    })
  })
})
