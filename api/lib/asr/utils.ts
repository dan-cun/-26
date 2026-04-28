import fs from 'fs'
import ffmpeg from 'fluent-ffmpeg'
import path from 'path'
import os from 'os'

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms))
}

export function jitter(ms: number) {
  return ms + Math.floor(Math.random() * Math.min(200, Math.max(20, ms * 0.2)))
}

export async function withRetry<T>(fn: () => Promise<T>, opts: { retries: number; baseDelayMs: number }) {
  let lastErr: unknown
  for (let i = 0; i <= opts.retries; i++) {
    try {
      return await fn()
    } catch (e) {
      lastErr = e
      if (i === opts.retries) break
      const backoff = Math.min(4000, opts.baseDelayMs * Math.pow(2, i))
      await sleep(jitter(backoff))
    }
  }
  throw lastErr
}

export async function ffprobeMeta(filePath: string): Promise<{ durationSec: number; sampleRate: number; channels: number; size: number }> {
  const stat = await fs.promises.stat(filePath)
  const size = stat.size
  const probe = await new Promise<Record<string, unknown>>((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, data) => {
      if (err) return reject(err)
      resolve(data)
    })
  })
  const stream = (Array.isArray(probe?.streams) ? probe.streams : []).find((s: Record<string, unknown>) => s.codec_type === 'audio') || {} as Record<string, unknown>
  const durationSec = Number(stream?.duration || (probe?.format as Record<string, unknown>)?.duration || 0)
  const sampleRate = Number(stream?.sample_rate || 0)
  const channels = Number(stream?.channels || 0)
  return { durationSec: Number.isFinite(durationSec) ? durationSec : 0, sampleRate, channels, size }
}

export async function preprocessWav(params: { wavPath: string; denoise: boolean }) {
  if (!params.denoise) return { wavPath: params.wavPath, tmpDir: null as string | null }
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'asr-wav-'))
  const outPath = path.join(tmpDir, 'clean.wav')
  await new Promise<void>((resolve, reject) => {
    ffmpeg(params.wavPath)
      .audioFilters(['afftdn', 'loudnorm'])
      .audioChannels(1)
      .audioFrequency(16000)
      .audioCodec('pcm_s16le')
      .format('wav')
      .output(outPath)
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .run()
  })
  return { wavPath: outPath, tmpDir }
}

export async function splitWav(params: { wavPath: string; segmentSec: number }) {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'asr-split-'))
  const pattern = path.join(tmpDir, 'seg-%03d.wav')
  await new Promise<void>((resolve, reject) => {
    ffmpeg(params.wavPath)
      .outputOptions([
        '-f segment',
        `-segment_time ${Math.max(5, Math.floor(params.segmentSec))}`,
        '-reset_timestamps 1',
      ])
      .audioCodec('pcm_s16le')
      .audioChannels(1)
      .audioFrequency(16000)
      .format('wav')
      .output(pattern)
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .run()
  })
  const files = (await fs.promises.readdir(tmpDir))
    .filter((f) => f.endsWith('.wav'))
    .map((f) => path.join(tmpDir, f))
    .sort((a, b) => a.localeCompare(b))
  return { files, tmpDir }
}

export function validateTranscript(text: string) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return { ok: false, confidence: 0, reason: 'RESULT_EMPTY' as const }
  const zh = (trimmed.match(/[\u4e00-\u9fa5]/g) || []).length
  const alpha = (trimmed.match(/[a-zA-Z]/g) || []).length
  const digits = (trimmed.match(/[0-9]/g) || []).length
  const useful = zh + alpha + digits
  if (useful < 8) return { ok: false, confidence: 0.15, reason: 'RESULT_LOW_CONFIDENCE' as const }
  const uniqueChars = new Set(trimmed.split('')).size
  const repRatio = uniqueChars / Math.max(1, trimmed.length)
  if (repRatio < 0.12) return { ok: false, confidence: 0.2, reason: 'RESULT_INVALID' as const }
  const confidence = Math.min(0.98, 0.35 + Math.min(0.55, useful / 220))
  return { ok: true, confidence, reason: '' }
}

