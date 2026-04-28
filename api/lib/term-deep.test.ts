import { describe, expect, it } from 'vitest'
import { enforceLength150to250, isSensitive, looksUnfactual } from './term-deep'

describe('term-deep helpers', () => {
  it('enforces max length 250', () => {
    const t = 'a'.repeat(400)
    const out = enforceLength150to250(t)
    expect(out.length).toBe(250)
  })

  it('detects sensitive words', () => {
    expect(isSensitive('这里包含毒品信息')).toBe(true)
    expect(isSensitive('正常教学内容')).toBe(false)
  })

  it('detects unfactual patterns', () => {
    expect(looksUnfactual('据统计，2024年有90%的人…')).toBe(true)
    expect(looksUnfactual('这是一个概念的定义与应用说明。')).toBe(false)
  })
})

