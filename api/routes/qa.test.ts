import { describe, expect, it } from 'vitest'
import { computeMasteryUpdate, extractKnowledge, gradeObjective } from '../lib/qa'

describe('QA 核心服务', () => {
  it('内容解析应提取基础结构化字段', () => {
    const k = extractKnowledge('牛顿第二定律 F = m*a。案例：小车加速实验。')
    expect(Array.isArray(k.concepts)).toBe(true)
    expect(Array.isArray(k.formulas)).toBe(true)
    expect(Array.isArray(k.keywords)).toBe(true)
    expect(k.formulas.length).toBeGreaterThanOrEqual(1)
  })

  it('客观题判分 single 应正确', () => {
    const r1 = gradeObjective(
      { question_type: 'single', correct_answer: { answer: 'A' }, score: 10 } as Parameters<typeof gradeObjective>[0],
      { text: 'A' },
    )
    const r2 = gradeObjective(
      { question_type: 'single', correct_answer: { answer: 'A' }, score: 10 } as Parameters<typeof gradeObjective>[0],
      { text: 'B' },
    )
    expect(r1.score).toBe(10)
    expect(r2.score).toBe(0)
  })

  it('掌握度更新应输出0-1范围', () => {
    const next = computeMasteryUpdate({
      previous: { 力学: 0.3 },
      tags: ['力学', '实验'],
      score100: 80,
    })
    expect(next['力学']).toBeGreaterThan(0.3)
    expect(next['力学']).toBeLessThanOrEqual(1)
    expect(next['实验']).toBeGreaterThan(0)
  })
})

