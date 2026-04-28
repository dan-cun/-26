import axios from 'axios'

async function oneUser(base: string, userId: string, sourceId: string) {
  const g = await axios.post(`${base}/api/qa/generate`, {
    sourceType: 'book',
    sourceId,
    userId,
    count: 3,
  })
  const setId = g.data?.data?.setId
  const s = await axios.get(`${base}/api/qa/sets/${setId}`)
  const qs = s.data?.data?.questions || []
  const answers = qs.map((q: any) => ({
    questionId: q.id,
    text: '压测回答',
    answers: q.question_type === 'multiple' ? [String(q.options?.[0] || '')] : undefined,
  }))
  await axios.post(`${base}/api/qa/submit`, { setId, userId, answers })
}

async function main() {
  const base = process.env.BASE_URL || 'http://localhost:5174'
  const users = Number(process.env.USERS || 20)
  const books = await axios.get(`${base}/api/books`)
  const sourceId = books.data?.data?.[0]?.id
  if (!sourceId) throw new Error('no source book found')

  const start = Date.now()
  await Promise.all(
    Array.from({ length: users }).map((_, i) => oneUser(base, `u_load_${i}_${Date.now()}`, sourceId)),
  )
  const ms = Date.now() - start
  console.log(`qa_load_ok users=${users} total_ms=${ms}`)
}

main().catch((e) => {
  console.error('qa_load_err', e?.message || e)
  process.exit(1)
})

