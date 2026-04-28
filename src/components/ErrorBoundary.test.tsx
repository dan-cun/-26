import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import ErrorBoundary from './ErrorBoundary'

function Boom(): React.JSX.Element {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  it('renders fallback when child throws', () => {
    render(
      <ErrorBoundary name="Boom" fallback={<div>fallback</div>}>
        <Boom />
      </ErrorBoundary>,
    )
    expect(screen.getByText('fallback')).toBeTruthy()
  })

  it('reports error to backend in dev endpoint', async () => {
    const oldFetch = globalThis.fetch
    const mockFetch = vi.fn().mockResolvedValue({ ok: true })
    globalThis.fetch = mockFetch as typeof fetch

    try {
      render(
        <ErrorBoundary name="Boom" fallback={<div>fallback</div>}>
          <Boom />
        </ErrorBoundary>,
      )
      expect(screen.getByText('fallback')).toBeTruthy()
      await Promise.resolve()
      expect(mockFetch).toHaveBeenCalled()
    } finally {
      globalThis.fetch = oldFetch
    }
  })
})
