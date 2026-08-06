import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DatabaseErrorState } from '@/components/states/DatabaseErrorState'

describe('DatabaseErrorState', () => {
  /**
   * The default copy explains the free tier pausing rather than reporting a
   * failure, because SCAFFOLD §9 makes this a normal-operation path.
   */
  it('explains the pause instead of just reporting a failure', () => {
    render(<DatabaseErrorState />)
    expect(screen.getByText('Could not reach the database')).toBeInTheDocument()
    expect(screen.getByText(/pauses when idle/)).toBeInTheDocument()
  })

  it('is announced as an alert, so it is not silent for a screen reader', () => {
    render(<DatabaseErrorState />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the database')
  })

  it('takes an overriding title and message', () => {
    render(
      <DatabaseErrorState
        title="That request could not be answered"
        message="threshold must be a number between 0 and 1"
      />,
    )
    expect(screen.getByText('That request could not be answered')).toBeInTheDocument()
    expect(
      screen.getByText('threshold must be a number between 0 and 1'),
    ).toBeInTheDocument()
  })

  /**
   * No handler means asking again cannot change the answer, so no button is
   * offered — a retry the reader cannot benefit from is worse than none.
   */
  it('offers no retry when the caller gave no handler', () => {
    render(<DatabaseErrorState />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('calls the handler when the retry is taken', async () => {
    const onRetry = vi.fn()
    render(<DatabaseErrorState onRetry={onRetry} />)

    await userEvent.click(screen.getByRole('button', { name: /Try again/ }))

    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('renders the same content compact, so the copy cannot drift between the two', () => {
    render(<DatabaseErrorState compact />)
    expect(screen.getByRole('alert')).toHaveTextContent('Could not reach the database')
  })
})
