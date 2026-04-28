import fs from 'fs'
import path from 'path'

type Level = 'info' | 'warn' | 'error'

function ensureDirSync(dirPath: string) {
  try {
    fs.mkdirSync(dirPath, { recursive: true })
  } catch { /* noop */ }
}

function safeSerialize(value: unknown) {
  try {
    return JSON.stringify(value)
  } catch {
    return JSON.stringify({ _nonserializable: true })
  }
}

function normalizeError(err: unknown) {
  if (!err) return null
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      stack: err.stack,
    }
  }
  return { message: String(err) }
}

function writeLine(filePath: string, line: string) {
  try {
    fs.appendFileSync(filePath, line + '\n', 'utf-8')
  } catch { /* noop */ }
}

export function log(level: Level, message: string, meta?: Record<string, unknown>) {
  const logsDir = path.resolve(process.cwd(), 'logs')
  ensureDirSync(logsDir)
  const base = {
    ts: new Date().toISOString(),
    level,
    message,
    meta: meta || {},
  }
  const line = safeSerialize(base)
  writeLine(path.join(logsDir, 'server.log'), line)
  if (level === 'error') writeLine(path.join(logsDir, 'error.log'), line)
}

export function logError(message: string, err?: unknown, meta?: Record<string, unknown>) {
  log('error', message, { ...(meta || {}), error: normalizeError(err) })
}

export function logWarn(message: string, meta?: Record<string, unknown>) {
  log('warn', message, meta)
}

export function logInfo(message: string, meta?: Record<string, unknown>) {
  log('info', message, meta)
}

