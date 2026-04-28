import { describe, expect, it } from 'vitest'
import { LI_BAI_PERIODS, LI_BAI_POINTS } from './libai'

describe('李白生平点位映射表', () => {
  it('必须是六个时期', () => {
    expect(LI_BAI_PERIODS).toHaveLength(6)
  })

  it('必须包含所有指定地点（包含庐山二次）', () => {
    const places = LI_BAI_POINTS.map((p) => p.place)
    const required = [
      '碎叶',
      '江油',
      '成都',
      '峨眉山',
      '渝州',
      '江陵',
      '安陆',
      '庐山',
      '金陵',
      '扬州',
      '长安',
      '商丘',
      '兖州',
      '庐山（二次）',
      '白帝城',
      '夜郎',
      '当涂',
    ]
    for (const r of required) {
      expect(places).toContain(r)
    }
  })

  it('每个点位都要包含时期、标题、坐标与关键词', () => {
    for (const p of LI_BAI_POINTS) {
      expect(p.periodId).toBeTruthy()
      expect(p.periodLabel).toBeTruthy()
      expect(p.title).toBeTruthy()
      expect(typeof p.lat).toBe('number')
      expect(typeof p.lon).toBe('number')
      expect(p.hintKeywords.length).toBeGreaterThan(0)
    }
  })
})

