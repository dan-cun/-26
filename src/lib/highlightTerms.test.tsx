import { describe, expect, it } from 'vitest'
import { highlightTerms } from './highlightTerms'

function collectKeys(nodes: unknown, out: string[]) {
  if (Array.isArray(nodes)) {
    nodes.forEach((n) => collectKeys(n, out))
    return
  }
  if (nodes != null && typeof nodes === 'object' && 'key' in nodes && nodes.key != null) {
    out.push(String(nodes.key))
  }
  const el = nodes as Record<string, Record<string, unknown>> | null
  const children = el?.props?.children
  if (children) collectKeys(children, out)
}

describe('highlightTerms', () => {
  it('generates unique keys for repeated occurrences', () => {
    const text = '函数是重要概念。函数也用于建模。函数函数函数。'
    const terms = [{ id: 't1', term_text: '函数' }]
    const out = highlightTerms({
      text,
      terms,
      onEnter: () => {},
      onLeave: () => {},
    })
    const keys: string[] = []
    collectKeys(out, keys)
    const uniq = new Set(keys)
    expect(keys.length).toBeGreaterThan(1)
    expect(uniq.size).toBe(keys.length)
  })
})

