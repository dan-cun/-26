import type { Request, Response, NextFunction } from 'express'
import { logError, logInfo } from '../lib/logger.js'

function pickHeader(req: Request, key: string) {
  const v = req.headers[key.toLowerCase()]
  if (Array.isArray(v)) return v.join(',')
  return typeof v === 'string' ? v : ''
}

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const startedAt = Date.now()
  const reqId = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  ;((req as unknown) as Record<string, unknown>).reqId = reqId

  res.on('finish', () => {
    const ms = Date.now() - startedAt
    const status = res.statusCode
    const meta = {
      reqId,
      method: req.method,
      path: req.originalUrl || req.url,
      status,
      ms,
      ua: pickHeader(req, 'user-agent'),
      ip: req.ip,
    }
    if (status >= 500) logError('http_request_failed', null, meta)
    else logInfo('http_request', meta)
  })

  next()
}

