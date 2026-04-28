import fs from 'fs'
import os from 'os'
import path from 'path'
import axios from 'axios'
import FormData from 'form-data'

function makeSilentWav({ seconds, sampleRate }: { seconds: number; sampleRate: number }) {
  const numChannels = 1
  const bitsPerSample = 16
  const blockAlign = (numChannels * bitsPerSample) / 8
  const byteRate = sampleRate * blockAlign
  const numSamples = Math.floor(seconds * sampleRate)
  const dataSize = numSamples * blockAlign

  const buffer = Buffer.alloc(44 + dataSize)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataSize, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(numChannels, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(byteRate, 28)
  buffer.writeUInt16LE(blockAlign, 32)
  buffer.writeUInt16LE(bitsPerSample, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataSize, 40)
  return buffer
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms))
}

async function main() {
  const baseUrl = process.env.BASE_URL || 'http://localhost:5173'
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'microcourse-smoke-'))
  const wavPath = path.join(tmpDir, 'demo.wav')

  const wav = makeSilentWav({ seconds: 1, sampleRate: 16000 })
  await fs.promises.writeFile(wavPath, wav)

  const form = new FormData()
  form.append('file', fs.createReadStream(wavPath), { filename: 'demo.wav', contentType: 'audio/wav' })

  const uploadRes = await axios.post(`${baseUrl}/api/microcourse/upload`, form, {
    headers: form.getHeaders(),
    maxBodyLength: Infinity,
    timeout: 120000,
  })

  if (!uploadRes.data?.success || !uploadRes.data?.data?.id) {
    throw new Error(`upload_failed ${JSON.stringify(uploadRes.data)}`)
  }

  const jobId = uploadRes.data.data.id as string

  for (let i = 0; i < 60; i++) {
    const statusRes = await axios.get(`${baseUrl}/api/microcourse/jobs/${jobId}`, { timeout: 10000 })
    const st = statusRes.data?.data?.status
    const prog = statusRes.data?.data?.progress
    if (st === 'succeeded') {
      const resultRes = await axios.get(`${baseUrl}/api/microcourse/jobs/${jobId}/result`, { timeout: 10000 })
      const graph = resultRes.data?.data?.graph_json
      console.log(`microcourse_smoke_ok jobId=${jobId} nodes=${graph?.nodes?.length || 0} edges=${graph?.edges?.length || 0}`)
      await fs.promises.rm(tmpDir, { recursive: true, force: true })
      return
    }
    if (st === 'failed') {
      throw new Error(`job_failed progress=${prog} error=${statusRes.data?.data?.error_message || ''}`)
    }
    await sleep(1000)
  }

  throw new Error('timeout_waiting_job')
}

main().catch((e) => {
  console.error('microcourse_smoke_err', e?.message || e)
  process.exit(1)
})

