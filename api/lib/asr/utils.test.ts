import { describe, expect, it } from 'vitest'
import { validateTranscript } from './utils.js'

describe('validateTranscript', () => {
  it('rejects empty', () => {
    const r = validateTranscript('')
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('RESULT_EMPTY')
  })

  it('rejects too short', () => {
    const r = validateTranscript('你好')
    expect(r.ok).toBe(false)
  })

  it('accepts normal Chinese text', () => {
    const r = validateTranscript('本节微课主要讲解函数的定义域与值域，并通过例题说明图像法判断单调性与极值。')
    expect(r.ok).toBe(true)
    expect(r.confidence).toBeGreaterThan(0.4)
  })
})

