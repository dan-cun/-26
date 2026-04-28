import { extractTermsFromText } from '../api/lib/zhipu.js'

async function main() {
  const result = await extractTermsFromText('人工智能与机器学习')
  const count = Array.isArray(result) ? result.length : 0
  console.log(`zhipu_smoke_ok terms_count=${count}`)
}

main().catch((e) => {
  console.error('zhipu_smoke_err', e?.message || e)
  process.exit(1)
})

