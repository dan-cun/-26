import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen } from '@testing-library/react'
import TermDetail from './TermDetail'

function mockJsonResponse(payload: unknown) {
  return {
    ok: true,
    json: async () => payload,
  } as Response
}

describe('TermDetail render order', () => {
  it('requests search after term loaded', async () => {
    const oldFetch = globalThis.fetch
    const calls: string[] = []

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      calls.push(url)

      if (url.includes('/api/terms/1') && !url.includes('/deep') && !url.includes('/search')) {
        return mockJsonResponse({
          success: true,
          data: {
            term_text: '函数',
            explanations: [{ explanation_text: '基础解释' }],
          },
        })
      }

      if (url.includes('/search')) {
        await new Promise((resolve) => setTimeout(resolve, 50))
        return mockJsonResponse({
          success: true,
          data: [
            {
              title: '链接1',
              url: 'https://moe.gov.cn',
              snippet: '摘要',
              publishedAt: new Date().toISOString(),
              organization: '教育部',
            },
          ],
          meta: { degraded: false, reason: '', cached: false },
        })
      }

      return {
        ok: false,
        json: async () => ({ success: false }),
      } as Response
    }) as typeof fetch

    try {
      render(
        <MemoryRouter initialEntries={['/term/1']}>
          <Routes>
            <Route path="/term/:termId" element={<TermDetail />} />
          </Routes>
        </MemoryRouter>,
      )

      await screen.findByText('链接1')

      const termIdx = calls.findIndex((x) => x.includes('/api/terms/1') && !x.includes('/search'))
      const searchIdx = calls.findIndex((x) => x.includes('/search'))

      expect(termIdx).toBeGreaterThanOrEqual(0)
      expect(searchIdx).toBeGreaterThanOrEqual(0)
      expect(termIdx).toBeLessThan(searchIdx)
      expect(screen.getByText('权威参考链接')).toBeTruthy()
      expect(screen.queryByText('AI 解释')).toBeNull()
    } finally {
      globalThis.fetch = oldFetch
    }
  })
})
