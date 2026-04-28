import express from 'express'
import fs from 'fs'
import path from 'path'
import { logError } from '../lib/logger.js'

const router = express.Router()

router.get('/logs/error', (req, res) => {
  try {
    const p = path.resolve(process.cwd(), 'logs', 'error.log')
    if (!fs.existsSync(p)) return res.status(200).json({ success: true, data: [] })
    const content = fs.readFileSync(p, 'utf-8')
    const lines = content
      .trim()
      .split('\n')
      .slice(-200)
      .map((l) => {
        try {
          return JSON.parse(l)
        } catch {
          return { raw: l }
        }
      })
    res.status(200).json({ success: true, data: lines })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/frontend-error', (req, res) => {
  try {
    const body = req.body || {}
    logError('frontend_error', null, {
      name: String(body.name || 'component'),
      message: String(body.message || ''),
      stack: String(body.stack || ''),
      componentStack: String(body.componentStack || ''),
      url: String(body.url || ''),
      ts: String(body.ts || ''),
    })
    res.status(200).json({ success: true })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

export default router
