import fs from 'fs'
import path from 'path'
import FormData from 'form-data'
import mime from 'mime-types'
import type { AsrEngine } from '../types.js'

export function createOpenAIWhisperEngine(): AsrEngine {
  return {
    name: 'openai_whisper',
    async transcribe({ wavPath, language, timeoutMs, signal }) {
      const apiKey = process.env.OPENAI_API_KEY || ''
      if (!apiKey) {
        const err = Object.assign(new Error('OPENAI_API_KEY missing'), { code: 'ASR_AUTH' })
        throw err
      }

      const form = new FormData()
      form.append('model', 'whisper-1')
      form.append('language', language || 'zh')
      form.append('response_format', 'json')
      form.append('file', fs.createReadStream(wavPath), {
        filename: path.basename(wavPath),
        contentType: mime.lookup(wavPath) || 'audio/wav',
      })

      const controller = new AbortController()
      const t = setTimeout(() => controller.abort(), timeoutMs)
      try {
        const resp = await fetch('https://api.openai.com/v1/audio/transcriptions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            ...(form.getHeaders() as Record<string, string>),
          },
          body: form as unknown as BodyInit,
          signal: signal || controller.signal,
        })
        if (!resp.ok) {
          const text = await resp.text().catch(() => '')
          const err = Object.assign(new Error(`openai whisper failed: ${resp.status} ${text}`), { code: resp.status === 401 || resp.status === 403 ? 'ASR_AUTH' : 'ASR_UNAVAILABLE' })
          throw err
        }
        const json = await resp.json().catch(() => ({})) as Record<string, unknown>
        const text = String(json?.text || '')
        return { text, endpoint: 'openai_whisper' }
      } finally {
        clearTimeout(t)
      }
    },
  }
}

