import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PathBreakdown } from '@/components/PathBreakdown'
import { multiplyShares } from '@/lib/format'
import type { OwnershipPath } from '@/lib/types'

const CASCADIA_CHAIN: OwnershipPath = {
  nodes: [
    { id: 'p-nadia', name: 'Nadia Or', kind: 'Person' },
    { id: 'c-meridian', name: 'Meridian Holdings', kind: 'Company' },
    { id: 'c-cascadia', name: 'Cascadia Infrastructure LLC', kind: 'Company' },
  ],
  weights: [0.8, 0.6],
  effective: 0.48,
}

describe('PathBreakdown', () => {
  it('names every entity on the chain', () => {
    render(<PathBreakdown path={CASCADIA_CHAIN} />)
    expect(screen.getByText('Nadia Or')).toBeInTheDocument()
    expect(screen.getByText('Meridian Holdings')).toBeInTheDocument()
    expect(screen.getByText('Cascadia Infrastructure LLC')).toBeInTheDocument()
  })

  /**
   * SC-002: a reader who has never heard the phrase "beneficial ownership" must
   * be able to restate the multiplication unaided. The product appearing without
   * its factors is the failure mode this component exists to prevent.
   */
  it('writes the multiplication out, factors and product together', () => {
    render(<PathBreakdown path={CASCADIA_CHAIN} />)
    expect(screen.getByText(/0\.80 × 0\.60 =/)).toBeInTheDocument()
    expect(screen.getByText('48.0%')).toBeInTheDocument()
  })

  it('shows the product the path carries, and it matches the arithmetic', () => {
    render(<PathBreakdown path={CASCADIA_CHAIN} />)
    expect(multiplyShares(CASCADIA_CHAIN.weights)).toBeCloseTo(
      CASCADIA_CHAIN.effective,
      10,
    )
  })

  /**
   * `weights[i]` is the stake `nodes[i]` holds in `nodes[i + 1]`, so there is
   * always exactly one more node than weight. An off-by-one here would print each
   * stake against the wrong company.
   */
  it('prints each stake against the entity it is held in', () => {
    render(<PathBreakdown path={CASCADIA_CHAIN} />)
    const steps = screen.getAllByText(/^(80|60)%$/)
    expect(steps.map(step => step.textContent)).toEqual(['80%', '60%'])
  })

  it('handles a single-hop chain, where the owner holds the company directly', () => {
    render(
      <PathBreakdown
        path={{
          nodes: [
            { id: 'p-solo', name: 'Solo Holder', kind: 'Person' },
            { id: 'c-delta', name: 'Delta Civil Works Inc', kind: 'Company' },
          ],
          weights: [0.6],
          effective: 0.6,
        }}
      />,
    )
    expect(screen.getByText(/0\.60 =/)).toBeInTheDocument()
    expect(screen.getByText('60.0%')).toBeInTheDocument()
  })

  /**
   * The glyph is the only thing on the line distinguishing a human being from a
   * company, and lucide renders a bare `<svg>` — an `aria-label` with no role is
   * not reliably exposed, so losing `role="img"` loses the fact.
   */
  it('marks each entity as a person or a company, announceably', () => {
    render(<PathBreakdown path={CASCADIA_CHAIN} />)
    expect(screen.getAllByRole('img', { name: 'Person' })).toHaveLength(1)
    expect(screen.getAllByRole('img', { name: 'Company' })).toHaveLength(2)
  })

  it('says nothing about truncation by default', () => {
    render(<PathBreakdown path={CASCADIA_CHAIN} />)
    expect(
      screen.queryByText('These are the largest chains, not all of them.'),
    ).not.toBeInTheDocument()
  })

  it('discloses truncation when the caller says the chains were capped (FR-009)', () => {
    render(<PathBreakdown path={CASCADIA_CHAIN} capped />)
    expect(
      screen.getByText('These are the largest chains, not all of them.'),
    ).toBeInTheDocument()
  })
})
