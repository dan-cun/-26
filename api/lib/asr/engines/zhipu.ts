import fs from 'fs'
import path from 'path'
import jwt from 'jsonwebtoken'
import FormData from 'form-data'
import mime from 'mime-types'
import axios from 'axios'
import type { AsrEngine } from '../types.js'

function generateToken(apiKey: string) {
  const [id, secret] = apiKey.split('.')
  if (!id || !secret) return ''
  const payload = {
    api_key: id,
    exp: Math.floor(Date.now() / 1000) + 3600,
    timestamp: Math.floor(Date.now() / 1000),
  }
  /* eslint-disable @typescript-eslint/no-explicit-any */
  return jwt.sign(payload, secret, {
    algorithm: 'HS256',
    header: { alg: 'HS256', sign_type: 'SIGN' } as any,
  } as any)
  /* eslint-enable @typescript-eslint/no-explicit-any */
}

export function createZhipuAsrEngine(): AsrEngine {
  return {
    name: 'zhipu',
    async transcribe({ wavPath, language, timeoutMs, signal }) {
      const apiKey = process.env.ZHIPU_AI_API_KEY || ''
      if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
        const err = Object.assign(new Error('ZHIPU_AI_API_KEY missing'), { code: 'ASR_AUTH' })
        throw err
      }
      const token = generateToken(apiKey)
      if (!token) {
        const err = Object.assign(new Error('ZHIPU_AI_API_KEY invalid'), { code: 'ASR_AUTH' })
        throw err
      }

      const form = new FormData()
      form.append('model', 'glm-asr')
      form.append('language', language || 'zh')
      form.append('file', fs.createReadStream(wavPath), {
        filename: path.basename(wavPath),
        contentType: mime.lookup(wavPath) || 'audio/wav',
      })

      const resp = await axios.post('https://open.bigmodel.cn/api/paas/v4/audio/transcriptions', form, {
        headers: {
          ...form.getHeaders(),
          Authorization: `Bearer ${token}`,
        },
        timeout: timeoutMs,
        signal: signal as AbortSignal,
      })

      const text = resp.data?.text || resp.data?.data?.text || ''
      return { text: String(text || ''), endpoint: 'zhipu' }
    },
  }
}

