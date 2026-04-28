import express from 'express'
import multer from 'multer'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { supabase } from '../lib/supabase.js'
import { extractAudioToWav, sha256, transcribeAudio, zhipuGenerateLogicGraph } from '../lib/microcourse.js'
import { parseCourseNameFromFilename } from '../lib/course-naming.js'
import { cacheSetJSON } from '../lib/cache.js'
import { emitResourceUploaded, persistResourceUploaded } from '../lib/resource-events.js'
import { logError } from '../lib/logger.js'

const router = express.Router()

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 300 * 1024 * 1024 },
})

async function updateJob(id: string, patch: Record<string, unknown>) {
  const payload = { ...patch, updated_at: new Date().toISOString() }
  const { error } = await supabase.from('microcourse_jobs').update(payload).eq('id', id)
  if (!error) return
  const msg = String(((error as unknown) as Record<string, unknown>)?.message || '')
  if (msg.toLowerCase().includes('transcript_meta') && msg.toLowerCase().includes('column')) {
    const { transcript_meta: _transcript_meta, ...rest } = payload as Record<string, unknown>
    await supabase.from('microcourse_jobs').update(rest).eq('id', id)
    return
  }
  throw error
}

router.get('/check', async (req, res) => {
  try {
    const fileHash = typeof req.query.fileHash === 'string' ? req.query.fileHash : ''
    if (!fileHash) {
      return res.status(400).json({ success: false, error: 'fileHash is required' })
    }

    const { data: existing, error } = await supabase
      .from('microcourse_jobs')
      .select('id, title, status, progress, created_at')
      .eq('file_hash', fileHash)
      .maybeSingle()

    if (error) throw error

    res.status(200).json({
      success: true,
      data: {
        found: Boolean(existing),
        job: existing || null,
      },
    })
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) })
  }
})

router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const file = req.file
    if (!file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' })
    }

    const fileHash = await sha256(file.buffer)
    const existing = await supabase.from('microcourse_jobs').select('id, status, progress').eq('file_hash', fileHash).maybeSingle()
    if (existing.data?.id) {
      return res.status(200).json({ success: true, data: existing.data, meta: { fast: true } })
    }

    const fileName = `${Date.now()}-${file.originalname}`
    const bucket = 'microcourse-videos'
    const uploadToBucket = async () => {
      return supabase.storage.from(bucket).upload(fileName, file.buffer, {
        contentType: file.mimetype,
        cacheControl: '3600',
      })
    }

    const { error: firstError } = await uploadToBucket()
    if (firstError) {
      const message = String(firstError.message || '')
      if (message.toLowerCase().includes('bucket')) {
        await supabase.storage.createBucket(bucket, { public: true })
        const { error: retryError } = await uploadToBucket()
        if (retryError) throw retryError
      } else {
        throw firstError
      }
    }

    const fileUrl = supabase.storage.from(bucket).getPublicUrl(fileName).data.publicUrl
    const parsedName = parseCourseNameFromFilename(file.originalname)

    const { data: job, error: jobError } = await supabase
      .from('microcourse_jobs')
      .insert({
        title: parsedName.normalizedTitle || file.originalname,
        file_url: fileUrl,
        file_type: file.mimetype,
        file_size: file.size,
        file_hash: fileHash,
        status: 'queued',
        progress: 0,
      })
      .select('id, status, progress')
      .single()

    if (jobError) throw jobError

    await supabase
      .from('learning_courses')
      .upsert({
        source_type: 'microcourse',
        source_id: job.id,
        original_filename: file.originalname,
        normalized_title: parsedName.normalizedTitle || file.originalname,
        grade: parsedName.grade,
        subject: parsedName.subject,
        chapter: parsedName.chapter,
        date_text: parsedName.dateText,
        updated_at: new Date().toISOString(),
      })

    res.status(200).json({ success: true, data: job })

    const eventCourseId = (typeof req.body?.courseId === 'string' && req.body.courseId) || job.id
    const eventUserId = typeof req.body?.uploaderId === 'string' && req.body.uploaderId ? req.body.uploaderId : 'anonymous'
    const uploadTime = new Date().toISOString()

    const resourceEvent = {
      fileName: file.originalname,
      fileType: file.mimetype,
      uploadTime,
      userId: eventUserId,
      courseId: eventCourseId,
    }
    const persisted = await persistResourceUploaded(resourceEvent)
    if (!persisted.ok) logError('resource_uploaded_persist_failed', null, { courseId: eventCourseId })
    emitResourceUploaded(resourceEvent)
    console.log('[resource:uploaded]', resourceEvent)

    setImmediate(async () => {
      const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'microcourse-video-'))
      const videoPath = path.join(tmpDir, 'video')
      try {
        await updateJob(job.id, { status: 'extracting_audio', progress: 10 })
        await fs.promises.writeFile(videoPath, file.buffer)

        const { tmpDir: audioTmp, wavPath } = await extractAudioToWav(videoPath)
        await updateJob(job.id, { status: 'transcribing', progress: 35 })

        const t = await transcribeAudio(wavPath)
        if (!t.transcript) {
          await updateJob(job.id, { status: 'failed', progress: 100, error_message: t.meta?.reason || '转写失败', transcript_meta: t.meta })
          await fs.promises.rm(audioTmp, { recursive: true, force: true })
          return
        }
        await updateJob(job.id, { transcript: t.transcript, transcript_meta: t.meta, status: 'analyzing', progress: 60 })

        const graph = await zhipuGenerateLogicGraph(t.transcript)
        const tags = Array.from(new Set((graph?.nodes || []).map((n: Record<string, unknown>) => String(n.label || '')).filter(Boolean))).slice(0, 50)
        await updateJob(job.id, { graph_json: graph, status: 'succeeded', progress: 100 })
        await supabase
          .from('learning_courses')
          .update({
            knowledge_tags: tags,
            difficulty_factor: Math.min(5, Math.max(1, Number((tags.length / 8).toFixed(2)))),
            updated_at: new Date().toISOString(),
          })
          .eq('source_type', 'microcourse')
          .eq('source_id', job.id)
        await cacheSetJSON(
          `learning_course:microcourse:${job.id}`,
          { sourceType: 'microcourse', sourceId: job.id, title: parsedName.normalizedTitle || file.originalname, tags },
          86400,
        )

        await fs.promises.rm(audioTmp, { recursive: true, force: true })
      } catch (e) {
        await updateJob(job.id, { status: 'failed', progress: 100, error_message: e instanceof Error ? e.message : String(e) })
      } finally {
        await fs.promises.rm(tmpDir, { recursive: true, force: true })
      }
    })
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) })
  }
})

router.get('/jobs/:id', async (req, res) => {
  try {
    const { id } = req.params
    const { data, error } = await supabase
      .from('microcourse_jobs')
      .select('id, title, status, progress, error_message, created_at, updated_at')
      .eq('id', id)
      .single()

    if (error) throw error
    res.status(200).json({ success: true, data })
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) })
  }
})

router.get('/jobs/:id/result', async (req, res) => {
  try {
    const { id } = req.params
    const withMeta = await supabase
      .from('microcourse_jobs')
      .select('id, transcript, graph_json, transcript_meta')
      .eq('id', id)
      .single()

    if (!withMeta.error) {
      return res.status(200).json({ success: true, data: withMeta.data })
    }

    const msg = String(((withMeta.error as unknown) as Record<string, unknown>)?.message || '')
    if (msg.toLowerCase().includes('transcript_meta') && msg.toLowerCase().includes('column')) {
      const fallback = await supabase
        .from('microcourse_jobs')
        .select('id, transcript, graph_json')
        .eq('id', id)
        .single()
      if (fallback.error) throw fallback.error
      return res.status(200).json({ success: true, data: { ...fallback.data, transcript_meta: {} } })
    }

    throw withMeta.error
  } catch (error) {
    res.status(500).json({ success: false, error: error instanceof Error ? error.message : String(error) })
  }
})

export default router
