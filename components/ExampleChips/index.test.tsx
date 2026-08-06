import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ExampleChips } from '@/components/ExampleChips'
import { BIDDERS } from '@/lib/bidders'

describe('ExampleChips', () => {
  it('renders one link per bidder, pointing at that company', () => {
    render(<ExampleChips />)

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(BIDDERS.length)

    for (const bidder of BIDDERS) {
      const link = screen.getByRole('link', { name: new RegExp(bidder.name) })
      expect(link).toHaveAttribute('href', `/company/${bidder.id}`)
    }
  })

  it('shows the editorial hook, which is the whole reason the chip exists', () => {
    render(<ExampleChips />)

    for (const bidder of BIDDERS) {
      expect(screen.getByText(bidder.hook)).toBeInTheDocument()
    }
  })

  it('shows each jurisdiction', () => {
    render(<ExampleChips />)

    for (const bidder of BIDDERS) {
      expect(
        screen.getByRole('link', { name: new RegExp(bidder.jurisdiction) }),
      ).toBeInTheDocument()
    }
  })
})
