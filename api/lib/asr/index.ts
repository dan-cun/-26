import fs from 'fs'
import { logError, logInfo, logWarn } from '../logger.js'
import { CircuitBreaker } from './circuit-breaker.js'
import type { AsrEngine, AsrErrorCode, AsrTranscriptionResult } from './types.js'
import { createZhipuAsrEngine } from './engines/zhipu.js'
import { createOpenAIWhisperEngine } from './engines/openai-whisper.js'
import { createHttpAsrEngine } from './engines/http-asr.js'
import { ffprobeMeta, preprocessWav, splitWav, validateTranscript, withRetry } from './utils.js'

const breakerByKey = new Map<string, CircuitBreaker>()

function getBreaker(key: string) {
  const existing = breakerByKey.get(key)
  if (existing) return existing
  const b = new CircuitBreaker(3, 30000)
  breakerByKey.set(key, b)
  return b
}

function classifyError(e: unknown): { code: AsrErrorCode; reason: string } {
  const msg = String(e instanceof Error ? e.message : e || '')
  const code = String((e as Record<string, unknown>)?.code || '')
  if (code === 'ASR_AUTH' || msg.toLowerCase().includes('api_key') || msg.toLowerCase().includes('unauthorized')) {
    return { code: 'ASR_AUTH', reason: '鉴权失败或未配置' }
  }
  if (msg.toLowerCase().includes('aborted') || msg.toLowerCase().includes('timeout')) {
    return { code: 'ASR_TIMEOUT', reason: '转写请求超时' }
  }
  return { code: 'ASR_UNAVAILABLE', reason: '转写服务不可用' }
}

function toAsrErrorCode(value: unknown, fallback: AsrErrorCode = 'ASR_UNAVAILABLE'): AsrErrorCode {
  switch (value) {
    case 'ASR_UNAVAILABLE':
    case 'ASR_TIMEOUT':
    case 'ASR_AUTH':
    case 'AUDIO_INVALID':
    case 'AUDIO_SILENT':
    case 'RESULT_EMPTY':
    case 'RESULT_LOW_CONFIDENCE':
    case 'RESULT_INVALID':
      return value
    default:
      return fallback
  }
}

function shouldUse(engine: AsrEngine, endpoint?: string) {
  const key = `${engine.name}:${endpoint || 'default'}`
  const b = getBreaker(key)
  return b.canRequest()
}

function markSuccess(engine: AsrEngine, endpoint?: string) {
  getBreaker(`${engine.name}:${endpoint || 'default'}`).onSuccess()
}

function markFailure(engine: AsrEngine, endpoint?: string) {
  getBreaker(`${engine.name}:${endpoint || 'default'}`).onFailure()
}

async function runEngine(engine: AsrEngine, params: { wavPath: string; language: string; timeoutMs: number }) {
  const startedAt = Date.now()
  const r = await withRetry(
    async () => {
      const res = await engine.transcribe({ wavPath: params.wavPath, language: params.language, timeoutMs: params.timeoutMs })
      return res
    },
    { retries: 1, baseDelayMs: 350 },
  )
  const latencyMs = Date.now() - startedAt
  return { ...r, latencyMs }
}

export async function transcribeWav(wavPath: string, opts?: { language?: string }):
  Promise<AsrTranscriptionResult> {
  const startedAtIso = new Date().toISOString()
  const startedAt = Date.now()
  const language = opts?.language || 'zh'
  if (!wavPath || !fs.existsSync(wavPath)) {
    return {
      text: '',
      meta: {
        engine: 'zhipu',
        degraded: true,
        reason: '音频文件不存在',
        errorCode: 'AUDIO_INVALID',
        startedAt: startedAtIso,
        finishedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      },
    }
  }

  try {
    const meta = await ffprobeMeta(wavPath)
    if (meta.size <= 44) {
      return {
        text: '',
        meta: {
          engine: 'zhipu',
          degraded: true,
          reason: '音频文件为空',
          errorCode: 'AUDIO_INVALID',
          durationSec: meta.durationSec,
          startedAt: startedAtIso,
          finishedAt: new Date().toISOString(),
          latencyMs: Date.now() - startedAt,
        },
      }
    }
    if (meta.durationSec > 0 && meta.durationSec < 0.8) {
      return {
        text: '',
        meta: {
          engine: 'zhipu',
          degraded: true,
          reason: '音频过短',
          errorCode: 'AUDIO_INVALID',
          durationSec: meta.durationSec,
          startedAt: startedAtIso,
          finishedAt: new Date().toISOString(),
          latencyMs: Date.now() - startedAt,
        },
      }
    }
    if (meta.durationSec >= 1 && meta.durationSec <= 3 && meta.size < 25 * 1024) {
      return {
        text: '',
        meta: {
          engine: 'zhipu',
          degraded: true,
          reason: '音频疑似静音或无有效语音',
          errorCode: 'AUDIO_SILENT',
          durationSec: meta.durationSec,
          startedAt: startedAtIso,
          finishedAt: new Date().toISOString(),
          latencyMs: Date.now() - startedAt,
        },
      }
    }
  } catch (e) {
    logWarn('asr_ffprobe_failed', { message: String(e instanceof Error ? e.message : e) })
  }

  const denoise = process.env.ASR_DENOISE === '1'
  const segmentSec = Math.max(0, Number(process.env.ASR_SEGMENT_SECONDS || 0))
  const confidenceMin = Math.max(0.1, Math.min(0.99, Number(process.env.ASR_CONFIDENCE_MIN || 0.55)))

  const pre = await preprocessWav({ wavPath, denoise })
  const workingWav = pre.wavPath

  const engines: AsrEngine[] = [createZhipuAsrEngine(), createOpenAIWhisperEngine(), createHttpAsrEngine()]
  const tryEngines = async (segPath: string) => {
    const errors: Array<{ engine: string; reason?: string; errorCode?: string }> = []
    for (const engine of engines) {
      if (!shouldUse(engine)) {
        logWarn('asr_breaker_open', { engine: engine.name })
        continue
      }
      try {
        const timeoutMs = engine.name === 'zhipu' ? 45000 : 30000
        logInfo('asr_attempt', { engine: engine.name })
        const r = await runEngine(engine, { wavPath: segPath, language, timeoutMs })
        const v = validateTranscript(r.text)
        const confidence = typeof r.confidence === 'number' ? r.confidence : v.confidence
        if (!v.ok || confidence < confidenceMin) {
          markFailure(engine, r.endpoint)
          errors.push({ engine: engine.name, reason: v.reason || 'RESULT_LOW_CONFIDENCE' })
          continue
        }
        markSuccess(engine, r.endpoint)
        return {
          ok: true as const,
          text: r.text.trim(),
          engine: engine.name,
          endpoint: r.endpoint,
          confidence,
        }
      } catch (e) {
        const classified = classifyError(e)
        markFailure(engine)
        logError('asr_engine_failed', e, { engine: engine.name, errorCode: classified.code })
        errors.push({ engine: engine.name, errorCode: classified.code, reason: classified.reason })
        continue
      }
    }
    return { ok: false as const, errors }
  }

  try {
    let segments: string[] = [workingWav]
    let tmpSplit: string | null = null
    if (segmentSec && segmentSec >= 10) {
      try {
        const sp = await splitWav({ wavPath: workingWav, segmentSec })
        if (sp.files.length >= 2) {
          segments = sp.files
          tmpSplit = sp.tmpDir
        } else {
          await fs.promises.rm(sp.tmpDir, { recursive: true, force: true }).catch(() => {})
        }
      } catch (e) {
        logWarn('asr_split_failed', { message: String(e instanceof Error ? e.message : e) })
      }
    }

    const texts: string[] = []
    let usedEngine: AsrEngine['name'] | null = null
    let usedEndpoint: string | undefined
    let minConfidence = 1
    for (const seg of segments) {
      const r = await tryEngines(seg)
      if (!r.ok) {
        const reason = r.errors?.[0]?.reason || '转写服务不可用'
        const errCode = toAsrErrorCode(r.errors?.[0]?.errorCode)
        return {
          text: '',
          meta: {
            engine: 'zhipu',
            degraded: true,
            reason,
            errorCode: errCode,
            segments: segments.length,
            startedAt: startedAtIso,
            finishedAt: new Date().toISOString(),
            latencyMs: Date.now() - startedAt,
          },
        }
      }
      texts.push(r.text)
      usedEngine = r.engine
      usedEndpoint = r.endpoint
      minConfidence = Math.min(minConfidence, r.confidence)
    }
    if (tmpSplit) await fs.promises.rm(tmpSplit, { recursive: true, force: true }).catch(() => {})
    if (pre.tmpDir) await fs.promises.rm(pre.tmpDir, { recursive: true, force: true }).catch(() => {})

    const merged = texts.join('\n').trim()
    const vv = validateTranscript(merged)
    if (!vv.ok) {
      return {
        text: '',
        meta: {
          engine: usedEngine || 'zhipu',
          endpoint: usedEndpoint,
          degraded: true,
          reason: '识别结果不符合业务规则',
          errorCode: toAsrErrorCode(vv.reason, 'RESULT_INVALID'),
          confidence: minConfidence,
          segments: segments.length,
          startedAt: startedAtIso,
          finishedAt: new Date().toISOString(),
          latencyMs: Date.now() - startedAt,
        },
      }
    }

    return {
      text: merged,
      meta: {
        engine: usedEngine || 'zhipu',
        endpoint: usedEndpoint,
        degraded: false,
        reason: '',
        confidence: minConfidence,
        segments: segments.length,
        startedAt: startedAtIso,
        finishedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      },
    }
  } catch (e) {
    logError('asr_pipeline_failed', e)
    if (pre.tmpDir) await fs.promises.rm(pre.tmpDir, { recursive: true, force: true }).catch(() => {})
    return {
      text: '',
      meta: {
        engine: 'zhipu',
        degraded: true,
        reason: '转写流程异常',
        errorCode: 'ASR_UNAVAILABLE',
        startedAt: startedAtIso,
        finishedAt: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      },
    }
  }
}
