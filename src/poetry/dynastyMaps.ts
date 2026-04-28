import type { MapBounds } from '@/store/poetrySlice'

export type DynastyMapEntry = {
  dynasty: string
  keywords: string[]
  imagePath: string
  bounds: MapBounds
}

// 精确校准的地图边界（通过已知城市经纬度与其在图片中的像素位置反算）
// 参考点: 碎叶(75.3E,42.8N)≈10%,25% / 长安(108.9E,34.3N)≈58%,42% / 成都(104E,30.6N)≈51%,50%
export const DYNASTY_MAPS: DynastyMapEntry[] = [
  {
    dynasty: '南宋',
    keywords: ['南宋'],
    imagePath: '/maps/nansong.jpg',
    bounds: { lonMin: 66, lonMax: 140, latMin: 4, latMax: 57, description: '南宋疆域图' },
  },
  {
    dynasty: '北宋',
    keywords: ['北宋'],
    imagePath: '/maps/beisong.jpg',
    bounds: { lonMin: 66, lonMax: 140, latMin: 4, latMax: 57, description: '北宋疆域图' },
  },
  {
    dynasty: '唐',
    keywords: ['唐', '唐朝', '唐代', '大唐'],
    imagePath: '/maps/tang.jpg',
    bounds: { lonMin: 72, lonMax: 133.5, latMin: 17, latMax: 51, description: '唐朝疆域图' },
  },
]

export function findDynastyMap(dynasty: string): DynastyMapEntry | null {
  // Exact match first
  for (const entry of DYNASTY_MAPS) {
    if (dynasty === entry.dynasty) return entry
  }
  // Keyword match
  for (const entry of DYNASTY_MAPS) {
    for (const kw of entry.keywords) {
      if (dynasty.includes(kw)) return entry
    }
  }
  // Fallback: 宋 → 北宋
  if (dynasty.includes('宋')) return DYNASTY_MAPS[1]
  return null
}
