import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EmptyState } from '@/components/states/EmptyState'

describe('EmptyState', () => {
  it('shows the title on its own', () => {
    render(<EmptyState title="No owners at this threshold" />)
    expect(screen.getByText('No owners at this threshold')).toBeInTheDocument()
  })

  it('adds the detail when there is something more to say', () => {
    render(
      <EmptyState
        title="No owners at this threshold"
        detail="Lower the threshold to see holdings that add up."
      />,
    )
    expect(
      screen.getByText('Lower the threshold to see holdings that add up.'),
    ).toBeInTheDocument()
  })

  it('renders an action when one is given', () => {
    render(
      <EmptyState title="Nothing here" action={<button type="button">Reset</button>} />,
    )
    expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument()
  })

  /**
   * An empty result is not an error and must not be announced as one — the
   * reader asked a question that has an answer, and the answer is "none".
   */
  it('is not an alert', () => {
    render(<EmptyState title="Nothing here" />)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
