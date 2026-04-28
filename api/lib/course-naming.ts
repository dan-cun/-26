export type ParsedCourseName = {
  normalizedTitle: string
  grade: string
  subject: string
  chapter: string
  dateText: string
}

function pick(pattern: RegExp, text: string) {
  const m = text.match(pattern)
  return m?.[1]?.trim() || ''
}

export function parseCourseNameFromFilename(filename: string): ParsedCourseName {
  const base = filename.replace(/\.[^.]+$/, '')
  const normalized = base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()

  const grade = pick(/((?:高|初|小)?[一二三四五六七八九十\d]+年级)/, normalized) || '未知年级'
  const subject =
    pick(/(语文|数学|英语|物理|化学|生物|历史|地理|政治|信息技术|计算机|科学)/, normalized) || '通识'
  const chapter = pick(/(第[\d一二三四五六七八九十百]+[章节讲课课时单元])/, normalized) || '未标注章节'
  const dateText = pick(/(\d{4}[年\-/.]\d{1,2}[月\-/.]\d{1,2}日?)/, normalized) || '未标注日期'

  const normalizedTitle = `${grade}-${subject}-${chapter}-${dateText}`.replace(/-未标注日期$/, '').replace(/-未标注章节/, '')

  return { normalizedTitle, grade, subject, chapter, dateText }
}

