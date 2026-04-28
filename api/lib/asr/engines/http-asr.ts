import fs from 'fs'
import path from 'path'
import FormData from 'form-data'
import mime from 'mime-types'
import type { AsrEngine } from '../types.js'

function parseEndpoints(env: string) {
  return env
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
}

export function createHttpAsrEngine(): AsrEngine {
  let rr = 0
  return {
    name: 'http_asr',
    async transcribe({ wavPath, language, timeoutMs, signal }) {
      const env = process.env.ASR_HTTP_ENDPOINTS || ''
      const endpoints = parseEndpoints(env)
      if (!endpoints.length) {
        const err = Object.assign(new Error('ASR_HTTP_ENDPOINTS missing'), { code: 'ASR_UNAVAILABLE' })
        throw err
      }
      const picked = endpoints[rr++ % endpoints.length]
      const url = picked.replace(/\/$/, '') + '/transcribe'

      const form = new FormData()
      form.append('language', language || 'zh')
      form.append('file', fs.createReadStream(wavPath), {
        filename: path.basename(wavPath),
        contentType: mime.lookup(wavPath) || 'audio/wav',
      })

      const controller = new AbortController()
      const t = setTimeout(() => controller.abort(), timeoutMs)
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: {
            ...(form.getHeaders() as Record<string, string>),
            ...(process.env.ASR_HTTP_API_KEY ? { 'x-api-key': process.env.ASR_HTTP_API_KEY } : {}),
          },
          body: form as unknown as BodyInit,
          signal: signal || controller.signal,
        })
        if (!resp.ok) {
          const text = await resp.text().catch(() => '')
          const err = Object.assign(new Error(`http asr failed: ${resp.status} ${text}`), { code: resp.status === 401 || resp.status === 403 ? 'ASR_AUTH' : 'ASR_UNAVAILABLE' })
          throw err
        }
        const json = await resp.json().catch(() => ({})) as Record<string, unknown>
        const text = String(json?.text || '')
        const confidence = typeof json?.confidence === 'number' ? json.confidence : undefined
        return { text, confidence, endpoint: picked }
      } finally {
        clearTimeout(t)
      }
    },
  }
}

