import { describe, expect, it } from 'vitest'
import { buildLiBaiSystemPrompt } from './poet'

describe('李白系统提示词', () => {
  it('必须包含时空标题、地点、时期与关键词约束', () => {
    const prompt = buildLiBaiSystemPrompt({
      id: 'changan',
      period: '长安翰林',
      place: '长安',
      title: '天宝三年（公元744年）',
      adYear: 744,
      age: 43,
      intro: '入长安，承恩召见，名动一时；然宫廷多拘束。',
      hintKeywords: ['清平调', '翰林'],
    })

    expect(prompt).toContain('天宝三年（公元744年）')
    expect(prompt).toContain('地点：长安')
    expect(prompt).toContain('时期：长安翰林')
    expect(prompt).toContain('清平调')
  })
})
