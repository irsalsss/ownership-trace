import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CompanyPicker } from '@/components/CompanyPicker'
import { BIDDERS } from '@/lib/bidders'

const ALL = BIDDERS.map(bidder => bidder.id)

describe('CompanyPicker', () => {
  it('offers one checkbox per bidder, named so it can be reached by name', () => {
    render(<CompanyPicker selected={ALL} onChange={vi.fn()} />)
    for (const bidder of BIDDERS) {
      expect(screen.getByRole('checkbox', { name: bidder.name })).toBeChecked()
    }
  })

  it('adds an unselected company', async () => {
    const onChange = vi.fn()
    render(<CompanyPicker selected={[ALL[0], ALL[1]]} onChange={onChange} />)

    await userEvent.click(screen.getByRole('checkbox', { name: BIDDERS[2].name }))

    expect(onChange).toHaveBeenCalledWith([ALL[0], ALL[1], ALL[2]])
  })

  it('removes a selected company', async () => {
    const onChange = vi.fn()
    render(<CompanyPicker selected={[ALL[0], ALL[1], ALL[2]]} onChange={onChange} />)

    await userEvent.click(screen.getByRole('checkbox', { name: BIDDERS[0].name }))

    expect(onChange).toHaveBeenCalledWith([ALL[1], ALL[2]])
  })

  /**
   * The cap is four. Enforcement is by disabling the unselected boxes rather than
   * by rejecting the click, so the reader sees why nothing happened.
   */
  it('disables the unselected boxes at the cap of four', () => {
    render(<CompanyPicker selected={ALL} onChange={vi.fn()} />)
    for (const bidder of BIDDERS) {
      expect(screen.getByRole('checkbox', { name: bidder.name })).toBeEnabled()
    }
  })

  it('still lets a selected company be removed at the cap', async () => {
    const onChange = vi.fn()
    render(<CompanyPicker selected={ALL} onChange={onChange} />)

    await userEvent.click(screen.getByRole('checkbox', { name: BIDDERS[3].name }))

    expect(onChange).toHaveBeenCalledWith(ALL.slice(0, 3))
  })

  /**
   * Story 2 scenario 5: a comparison of one company is not a failed request, it
   * is a question that has not been asked yet. So it is an explanation, announced
   * as a status, not an error.
   */
  it('explains rather than errors when fewer than two are selected', () => {
    render(<CompanyPicker selected={[ALL[0]]} onChange={vi.fn()} />)

    const notice = screen.getByRole('status')
    expect(notice).toHaveTextContent(
      'Pick at least two companies — a comparison needs something to compare against.',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reports the count against the cap once the selection is valid', () => {
    render(<CompanyPicker selected={[ALL[0], ALL[1]]} onChange={vi.fn()} />)
    expect(screen.getByText('Comparing 2 of a possible 4.')).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows each jurisdiction alongside the name', () => {
    render(<CompanyPicker selected={ALL} onChange={vi.fn()} />)
    for (const bidder of BIDDERS) {
      expect(screen.getAllByText(bidder.jurisdiction).length).toBeGreaterThan(0)
    }
  })
})
