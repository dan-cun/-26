import { describe, expect, it } from 'vitest'

function computeTranscriptDisplay(input: { transcript?: string; transcriptMeta?: { degraded?: boolean; reason?: string } }) {
  const raw = String(input.transcript || '')
  const meta = input.transcriptMeta || {}
  const degradedByMeta = Boolean(meta?.degraded)
  const reasonByMeta = typeof meta?.reason === 'string' ? meta.reason : ''
  const firstLine = raw.split('\n')[0] || ''
  const legacyDegraded = /^（.*(演示转写文本|接口不可用|未配置智谱).*）$/.test(firstLine)
  const text = legacyDegraded ? raw.split('\n').slice(1).join('\n').trim() : raw
  const degraded = degradedByMeta || legacyDegraded
  const reason = reasonByMeta || (legacyDegraded ? firstLine.replace(/^（|）$/g, '') : '')
  return { text, degraded, reason }
}

describe('Microcourse transcript display', () => {
  it('strips legacy prefix line and shows degraded', () => {
    const r = computeTranscriptDisplay({
      transcript: '（转写接口不可用或调用失败，已使用演示转写文本）\n你好\n世界',
    })
    expect(r.degraded).toBe(true)
    expect(r.text).toBe('你好\n世界')
    expect(r.reason).toContain('演示转写文本')
  })

  it('uses meta for degraded reason', () => {
    const r = computeTranscriptDisplay({
      transcript: '你好',
      transcriptMeta: { degraded: true, reason: '未配置 ZHIPU_AI_API_KEY' },
    })
    expect(r.degraded).toBe(true)
    expect(r.text).toBe('你好')
    expect(r.reason).toBe('未配置 ZHIPU_AI_API_KEY')
  })
})

