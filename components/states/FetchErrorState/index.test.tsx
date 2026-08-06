import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { FetchErrorState } from '@/components/states/FetchErrorState'
import { FetchError } from '@/lib/query'

describe('FetchErrorState', () => {
  it('renders the database copy and a retry for a 503', () => {
    render(<FetchErrorState error={new FetchError(503, 'unreachable')} onRetry={vi.fn()} />)
    expect(screen.getByText('Could not reach the database')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument()
  })

  /**
   * A 400 is the reader's own request, not an outage. Reporting it as a database
   * failure offers a cure for a problem they do not have, so the retry is
   * withheld and the server's sentence is shown instead of the database copy.
   */
  it('withholds the retry on a 400 and shows the server\'s own sentence', () => {
    render(
      <FetchErrorState
        error={new FetchError(400, 'threshold must be a number between 0 and 1')}
        onRetry={vi.fn()}
      />,
    )
    expect(screen.getByText('That request could not be answered')).toBeInTheDocument()
    expect(
      screen.getByText('threshold must be a number between 0 and 1'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('treats a thrown non-FetchError as unreachable, which is the likely cause', () => {
    render(<FetchErrorState error={new TypeError('Failed to fetch')} onRetry={vi.fn()} />)
    expect(screen.getByText('Could not reach the database')).toBeInTheDocument()
  })

  it('gives an unexpected status its own copy rather than blaming the database', () => {
    render(<FetchErrorState error={new FetchError(418, 'teapot')} onRetry={vi.fn()} />)
    expect(screen.getByText('Something went wrong')).toBeInTheDocument()
  })

  it('shows no retry when the caller passed no handler, whatever the status', () => {
    render(<FetchErrorState error={new FetchError(503, 'unreachable')} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
