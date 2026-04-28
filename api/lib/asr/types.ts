export type AsrEngineName = 'zhipu' | 'openai_whisper' | 'http_asr'

export type AsrErrorCode =
  | 'ASR_UNAVAILABLE'
  | 'ASR_TIMEOUT'
  | 'ASR_AUTH'
  | 'AUDIO_INVALID'
  | 'AUDIO_SILENT'
  | 'RESULT_EMPTY'
  | 'RESULT_LOW_CONFIDENCE'
  | 'RESULT_INVALID'

export type AsrTranscriptionMeta = {
  engine: AsrEngineName
  endpoint?: string
  degraded: boolean
  reason: string
  errorCode?: AsrErrorCode
  confidence?: number
  durationSec?: number
  segments?: number
  attemptCount?: number
  startedAt: string
  finishedAt: string
  latencyMs: number
}

export type AsrTranscriptionResult = {
  text: string
  meta: AsrTranscriptionMeta
}

export type AsrEngine = {
  name: AsrEngineName
  transcribe(params: { wavPath: string; language: string; timeoutMs: number; signal?: AbortSignal }): Promise<{ text: string; confidence?: number; endpoint?: string }>
}

