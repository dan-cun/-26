import { describe, expect, it } from 'vitest'
import { pickEduResults, scoreEduDomain, type EduSearchItem } from './edu-search'

describe('edu-search', () => {
  it('scores edu/gov higher', () => {
    expect(scoreEduDomain('moe.gov.cn')).toBeGreaterThan(90)
    expect(scoreEduDomain('pku.edu.cn')).toBeGreaterThan(80)
    expect(scoreEduDomain('example.com')).toBeLessThan(80)
  })

  it('picks recent and authoritative results', () => {
    const now = new Date().toISOString()
    const old = new Date(Date.now() - 400 * 24 * 3600 * 1000).toISOString()
    const items: EduSearchItem[] = [
      { title: '旧内容', url: 'https://moe.gov.cn/a', snippet: 'x', publishedAt: old, organization: '教育部', score: 100 },
      { title: '新内容', url: 'https://moe.gov.cn/b', snippet: 'y', publishedAt: now, organization: '教育部', score: 100 },
      { title: '低权威', url: 'https://example.com/c', snippet: 'z', publishedAt: now, organization: 'example', score: 60 },
    ]
    const picked = pickEduResults(items)
    expect(picked.length).toBe(1)
    expect(picked[0].url).toContain('moe.gov.cn/b')
  })
})

