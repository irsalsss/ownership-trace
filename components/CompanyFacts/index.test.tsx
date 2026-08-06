import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CompanyFacts } from '@/components/CompanyFacts'
import type { Company } from '@/lib/types'

function company(overrides: Partial<Company> = {}): Company {
  return {
    id: 'c-cascadia',
    name: 'Cascadia Infrastructure LLC',
    jurisdiction: 'KY',
    jurisdictionName: 'Cayman Islands',
    isOffshore: true,
    incorporated: 2014,
    status: 'active',
    isBidder: true,
    directors: [
      { name: 'R. Vance', role: 'Director' },
      { name: 'L. Okafor', role: 'Secretary' },
    ],
    shareholders: [
      { name: 'Meridian Holdings', percent: 0.45, kind: 'Company' },
      { name: 'Nadia Or', percent: 0.125, kind: 'Person' },
    ],
    ...overrides,
  }
}

describe('CompanyFacts', () => {
  /**
   * "KY — Cayman Islands (offshore)" rather than a bare code is the whole reason
   * Q8 traverses `REGISTERED_IN` (R17). A reader cannot tell what KY means.
   */
  it('spells the jurisdiction out and says when it is offshore', () => {
    render(<CompanyFacts company={company()} />)
    expect(screen.getByText(/Cayman Islands/)).toHaveTextContent(
      'Cayman Islands (offshore)',
    )
    expect(screen.getByText('KY')).toBeInTheDocument()
  })

  it('omits the offshore note for an onshore company', () => {
    render(
      <CompanyFacts
        company={company({ jurisdiction: 'OR', jurisdictionName: 'Oregon', isOffshore: false })}
      />,
    )
    expect(screen.queryByText(/offshore/)).not.toBeInTheDocument()
  })

  it('survives a jurisdiction with no registered name', () => {
    render(<CompanyFacts company={company({ jurisdictionName: null })} />)
    expect(screen.getByText('KY')).toBeInTheDocument()
    expect(screen.getByText(/\(offshore\)/)).toBeInTheDocument()
  })

  it('lists the directors, which is where control-without-ownership shows up', () => {
    render(<CompanyFacts company={company()} />)
    expect(screen.getByText('R. Vance')).toBeInTheDocument()
    expect(screen.getByText('Secretary')).toBeInTheDocument()
  })

  it('says so plainly when there is no board, rather than showing nothing', () => {
    render(<CompanyFacts company={company({ directors: [] })} />)
    expect(
      screen.getByText('None on file — this company has no board.'),
    ).toBeInTheDocument()
  })

  it('says so plainly when no shareholding is recorded', () => {
    render(<CompanyFacts company={company({ shareholders: [] })} />)
    expect(
      screen.getByText('No shareholding is recorded against this company.'),
    ).toBeInTheDocument()
  })

  /**
   * Shares are 0–1 fractions everywhere and are converted exactly once, in
   * `lib/format.ts`. A `0.45` reaching this component as `45` is a bug, so the
   * assertion is on the rendered string rather than on the prop.
   */
  it('renders a 0–1 fraction as a percentage at the shared precision', () => {
    render(<CompanyFacts company={company()} />)
    expect(screen.getByText('45.0%')).toBeInTheDocument()
    expect(screen.getByText('12.5%')).toBeInTheDocument()
  })

  /**
   * lucide renders a bare `<svg>`, and an `aria-label` on an element with no role
   * is not reliably announced — the glyph is the only thing on the row saying
   * whether a shareholder is a human being.
   */
  it('marks each shareholder as a person or a company, announceably', () => {
    render(<CompanyFacts company={company()} />)

    const shareholders = within(
      screen.getByRole('list', { name: 'Direct shareholders' }),
    )
    const [meridian, nadia] = shareholders.getAllByRole('listitem')

    expect(within(meridian).getByRole('img', { name: 'Company' })).toBeInTheDocument()
    expect(within(meridian).getByText('Meridian Holdings')).toBeInTheDocument()
    expect(within(nadia).getByRole('img', { name: 'Person' })).toBeInTheDocument()
    expect(within(nadia).getByText('Nadia Or')).toBeInTheDocument()
  })

  it('leaves the director glyphs out of the accessibility tree — the role label says it', () => {
    render(<CompanyFacts company={company()} />)
    // Two shareholders, two glyphs. The directors' User icons are aria-hidden,
    // because "Directors" is already the term on the row.
    expect(screen.getAllByRole('img')).toHaveLength(2)
  })

  it('says these are direct holdings only, so the panel is not read as the full trace', () => {
    render(<CompanyFacts company={company()} />)
    expect(screen.getByText(/Direct holdings only/)).toBeInTheDocument()
  })
})
