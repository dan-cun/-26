import express from 'express'
import { onResourceUploaded } from '../lib/resource-events.js'
import { supabase } from '../lib/supabase.js'

const router = express.Router()

router.get('/resources', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  ;(res as unknown as { flushHeaders?: () => void }).flushHeaders?.()

  const unsubscribe = onResourceUploaded((event) => {
    res.write(`event: resource:uploaded\n`)
    res.write(`data: ${JSON.stringify(event)}\n\n`)
  })

  const heartbeat = setInterval(() => {
    res.write(`event: ping\n`)
    res.write(`data: {}\n\n`)
  }, 15000)

  req.on('close', () => {
    clearInterval(heartbeat)
    unsubscribe()
  })
})

router.get('/resources/recent', async (req, res) => {
  try {
    const limit = Math.min(20, Math.max(1, Number(req.query.limit || 10)))
    const { data, error } = await supabase
      .from('operation_logs')
      .select('*')
      .eq('action', 'resource:uploaded')
      .order('created_at', { ascending: false })
      .limit(limit)
    if (error) throw error
    res.status(200).json({
      success: true,
      data: (data || []).map((x: Record<string, unknown>) => x.payload),
    })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

export default router
