import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  FactsLoading,
  FlagPanelLoading,
  OwnerListLoading,
  SearchResultsLoading,
} from '@/components/states/LoadingState'

/**
 * All four are graded loading states (FR-006). What is asserted here is the part
 * a screen reader depends on: `aria-busy` plus a name saying *what* is loading.
 * A skeleton with neither is a silent blank region.
 */
describe('the loading states', () => {
  it('announces the owner list as busy, and says which list', () => {
    render(<OwnerListLoading />)
    const list = screen.getByRole('list', { name: 'Loading owners' })
    expect(list).toHaveAttribute('aria-busy', 'true')
  })

  it('draws the number of placeholder rows it was asked for', () => {
    render(<OwnerListLoading rows={7} />)
    const list = screen.getByRole('list', { name: 'Loading owners' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(7)
  })

  it('defaults to three owner rows', () => {
    render(<OwnerListLoading />)
    const list = screen.getByRole('list', { name: 'Loading owners' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
  })

  it('announces the search results as busy', () => {
    render(<SearchResultsLoading />)
    expect(screen.getByRole('list', { name: 'Searching' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
  })

  it('announces the flag panel as busy', () => {
    render(<FlagPanelLoading />)
    expect(screen.getByRole('list', { name: 'Loading flags' })).toHaveAttribute(
      'aria-busy',
      'true',
    )
  })

  it('announces the company facts as busy', () => {
    render(<FactsLoading />)
    expect(screen.getByLabelText('Loading company facts')).toHaveAttribute(
      'aria-busy',
      'true',
    )
  })

  /**
   * Nothing here is a real figure. A skeleton that leaked text into the
   * accessibility tree would be read aloud as if it were data.
   */
  it('exposes no readable text, only the busy announcement', () => {
    render(<OwnerListLoading />)
    expect(
      screen.getByRole('list', { name: 'Loading owners' }),
    ).toHaveTextContent('')
  })
})
