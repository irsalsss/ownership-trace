import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FlagPanel } from '@/components/FlagPanel'
import { QUERY_LIMITS } from '@/lib/limits'
import type { Flag } from '@/lib/types'

const SUB_THRESHOLD: Flag = {
  kind: 'sub-threshold-aggregation',
  personId: 'p-nadia',
  name: 'Nadia Or',
  total: 0.27,
  largestSinglePath: 0.11,
}

const CIRCULAR: Flag = {
  kind: 'circular-ownership',
  cycle: ['Alpha Ltd', 'Beta Ltd'],
  cycleIds: ['c-alpha', 'c-beta'],
}

const DORMANT: Flag = {
  kind: 'dormant-shareholder',
  companyId: 'c-shell',
  name: 'Shell Nominees Ltd',
  jurisdiction: 'KY',
  incorporated: 2011,
}

describe('FlagPanel', () => {
  it('says nothing was found, and names what was checked', () => {
    render(<FlagPanel flags={[]} />)
    expect(screen.getByText('No flags found')).toBeInTheDocument()
    expect(screen.getByText(/holdings that stay under the line/)).toBeInTheDocument()
  })

  it('renders one row per flag', () => {
    render(<FlagPanel flags={[SUB_THRESHOLD, CIRCULAR, DORMANT]} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })

  describe('the sub-threshold flag', () => {
    it('states the total and the largest single chain', () => {
      render(<FlagPanel flags={[SUB_THRESHOLD]} />)
      expect(screen.getByText(/holds 27\.0% in total/)).toBeInTheDocument()
      expect(screen.getByText(/largest single chain is 11\.0%/)).toBeInTheDocument()
    })

    /**
     * FR-023: the link goes to the owner row on the same page, by id. The row
     * carries `id="owner-<id>"`, which is what makes the anchor land.
     */
    it('links to the owner row by id, never by name', () => {
      render(<FlagPanel flags={[SUB_THRESHOLD]} />)
      expect(screen.getByRole('link', { name: 'Nadia Or' })).toHaveAttribute(
        'href',
        '#owner-p-nadia',
      )
    })
  })

  describe('the circular-ownership flag', () => {
    it('walks the loop and explains why it has no top', () => {
      render(<FlagPanel flags={[CIRCULAR]} />)
      expect(screen.getByText('Ownership loops back on itself')).toBeInTheDocument()
      expect(screen.getByText(/no person sits at the top of this chain/)).toBeInTheDocument()
    })

    /**
     * `cycle[i]` is rendered and `cycleIds[i]` is linked. Q5 returns the two
     * positionally aligned and they are not re-zipped, so a shift here sends
     * every name to the wrong company.
     */
    it('links each name to its own company id', () => {
      render(<FlagPanel flags={[CIRCULAR]} />)
      expect(screen.getByRole('link', { name: 'Alpha Ltd' })).toHaveAttribute(
        'href',
        '/company/c-alpha',
      )
      expect(screen.getByRole('link', { name: 'Beta Ltd' })).toHaveAttribute(
        'href',
        '/company/c-beta',
      )
    })

    it('separates the hops so the loop reads as a direction', () => {
      render(<FlagPanel flags={[CIRCULAR]} />)
      expect(screen.getByRole('listitem')).toHaveTextContent('Alpha Ltd → Beta Ltd')
    })
  })

  describe('the dormant-shareholder flag', () => {
    it('gives the filing facts that justify the flag', () => {
      render(<FlagPanel flags={[DORMANT]} />)
      expect(screen.getByText(/Incorporated in KY in 2011/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Shell Nominees Ltd' })).toHaveAttribute(
        'href',
        '/company/c-shell',
      )
    })
  })

  describe('truncation (FR-009)', () => {
    it('says nothing when no kind hit its cap', () => {
      render(<FlagPanel flags={[SUB_THRESHOLD, CIRCULAR, DORMANT]} />)
      expect(screen.queryByText(/There may be more/)).not.toBeInTheDocument()
    })

    /**
     * The regression per-kind caps exist for: twenty truncated sub-threshold
     * flags with no loop and no dormant shareholder used to disclose nothing,
     * because the old test summed three independent LIMITs.
     */
    it('discloses one maxed kind even when the other two returned nothing', () => {
      const flags = Array.from(
        { length: QUERY_LIMITS.SUB_THRESHOLD_FLAGS },
        (_, i) => ({ ...SUB_THRESHOLD, personId: `p-${i}`, name: `Person ${i}` }),
      )
      render(<FlagPanel flags={flags} />)
      expect(
        screen.getByText(
          'Showing the first 20 owners whose holdings add up. There may be more.',
        ),
      ).toBeInTheDocument()
    })
  })

  /**
   * The amber rule. `--flag` and `TriangleAlert` carry one meaning between them
   * and appear only here; the glyph is decorative alongside the sentence beside
   * it, so it stays out of the accessibility tree rather than being read twice.
   */
  it('marks every flag row with the warning glyph, hidden from the reader\'s ears', () => {
    render(<FlagPanel flags={[SUB_THRESHOLD, CIRCULAR, DORMANT]} />)
    for (const row of screen.getAllByRole('listitem')) {
      expect(within(row).queryByRole('img')).not.toBeInTheDocument()
    }
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })
})
