import fs from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import ffmpeg from 'fluent-ffmpeg'
import ffmpegPath from 'ffmpeg-static'
import axios from 'axios'
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
import { transcribeWav } from './asr/index.js'

dotenv.config({ path: path.resolve(process.cwd(), '.env') })
dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true })

if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath)
}

function generateZhipuToken(apiKey: string) {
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

export async function sha256(buffer: Buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

export async function extractAudioToWav(inputVideoPath: string) {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'microcourse-'))
  const outputPath = path.join(tmpDir, 'audio.wav')

  await new Promise<void>((resolve, reject) => {
    ffmpeg(inputVideoPath)
      .noVideo()
      .audioChannels(1)
      .audioFrequency(16000)
      .audioCodec('pcm_s16le')
      .format('wav')
      .output(outputPath)
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .run()
  })

  return { tmpDir, wavPath: outputPath }
}

export async function transcribeAudio(wavPath: string) {
  const r = await transcribeWav(wavPath, { language: 'zh' })
  return { transcript: r.text, meta: r.meta }
}

export async function zhipuGenerateLogicGraph(transcript: string) {
  const apiKey = process.env.ZHIPU_AI_API_KEY || ''
  if (!apiKey || apiKey === 'your-zhipu-ai-key-here') {
    return {
      nodes: [
        { id: 'n1', label: '函数基础', level: 0 },
        { id: 'n2', label: '定义域', level: 1 },
        { id: 'n3', label: '值域', level: 1 },
        { id: 'n4', label: '图像法判断', level: 2 },
        { id: 'n5', label: '单调性', level: 3 },
        { id: 'n6', label: '极值', level: 3 },
      ],
      edges: [
        { from: 'n1', to: 'n2', rel: '包含' },
        { from: 'n1', to: 'n3', rel: '包含' },
        { from: 'n2', to: 'n4', rel: '推导' },
        { from: 'n3', to: 'n4', rel: '推导' },
        { from: 'n4', to: 'n5', rel: '应用' },
        { from: 'n4', to: 'n6', rel: '应用' },
      ],
      summary: '从定义域和值域出发，利用函数图像判断单调性与极值。',
    }
  }

  const token = generateZhipuToken(apiKey)
  const prompt = `你是教学分析助手。给你一段微课转写文本，请输出"知识逻辑图"的 JSON：\n\n要求：\n1) 仅输出 JSON（不要 markdown）。\n2) JSON 结构：{\n  "nodes": [{"id":"n1","label":"...","level":0}],\n  "edges": [{"from":"n1","to":"n2","rel":"前置/包含/推导/应用"}],\n  "summary": "<=120字"\n}\n3) nodes 数量 6-14 个，level 从 0 开始。\n4) 逻辑必须是树或有向无环图。\n\n转写文本：\n${transcript.slice(0, 6000)}`

  const response = await axios.post(
    'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    {
      model: 'glm-4',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
    },
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      timeout: 120000,
    },
  )

  const content = response.data?.choices?.[0]?.message?.content
  const parsed = JSON.parse(content)
  return parsed
}
