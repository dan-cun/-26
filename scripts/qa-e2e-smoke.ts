import axios from 'axios'

async function main() {
  const base = process.env.BASE_URL || 'http://localhost:5174'
  const userId = `u_smoke_${Date.now()}`

  const books = await axios.get(`${base}/api/books`)
  const bookId = books.data?.data?.[0]?.id
  if (!bookId) throw new Error('no book found for smoke')

  const gen = await axios.post(`${base}/api/qa/generate`, {
    sourceType: 'book',
    sourceId: bookId,
    userId,
    count: 3,
  })
  if (!gen.data?.success) throw new Error('generate failed')
  const setId = gen.data.data.setId

  const set = await axios.get(`${base}/api/qa/sets/${setId}`)
  const questions = set.data?.data?.questions || []
  if (!questions.length) throw new Error('no questions')

  const answers = questions.map((q: any) => ({
    questionId: q.id,
    text: q.question_type === 'single' ? String(q.options?.[0] || '') : '测试作答',
    answers: q.question_type === 'multiple' ? [String(q.options?.[0] || '')] : undefined,
    code: q.question_type === 'code' ? 'function main(){console.log(\"ok\")}; main();' : undefined,
  }))
  const submit = await axios.post(`${base}/api/qa/submit`, { setId, userId, answers })
  if (!submit.data?.success) throw new Error('submit failed')

  const traj = await axios.get(`${base}/api/qa/trajectory?userId=${encodeURIComponent(userId)}`)
  if (!traj.data?.success) throw new Error('trajectory failed')

  console.log(`qa_e2e_ok setId=${setId} score100=${submit.data.data.score100}`)
}

main().catch((e) => {
  console.error('qa_e2e_err', e?.message || e)
  process.exit(1)
})

