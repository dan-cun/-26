import express from 'express'
import multer from 'multer'
import os from 'os'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
import { z } from 'zod'
import pdf from 'pdf-parse'
import { supabase } from '../lib/supabase.js'
import { extractTermsFromText } from '../lib/zhipu.js'
import { parseCourseNameFromFilename } from '../lib/course-naming.js'
import { cacheSetJSON } from '../lib/cache.js'
import { emitResourceUploaded, persistResourceUploaded } from '../lib/resource-events.js'
import { logError } from '../lib/logger.js'
import { extractAudioToWav, transcribeAudio, zhipuGenerateLogicGraph } from '../lib/microcourse.js'

const router = express.Router()

type UploadTarget = 'book' | 'microcourse'

const initSchema = z.object({
  target: z.enum(['book', 'microcourse']),
  fileName: z.string().min(1),
  fileSize: z.number().int().min(1),
  fileHash: z.string().min(16),
  fileType: z.string().min(1),
  courseId: z.string().optional(),
  uploaderId: z.string().optional(),
})

const completeSchema = z.object({
  uploadId: z.string().min(10),
})

const uploadRoot = path.join(os.tmpdir(), 'trae-uploads')

function dirFor(uploadId: string) {
  return path.join(uploadRoot, uploadId)
}

function manifestPath(uploadId: string) {
  return path.join(dirFor(uploadId), 'manifest.json')
}

type UploadManifest = {
  uploadId: string
  target: UploadTarget
  fileName: string
  fileSize: number
  fileHash: string
  fileType: string
  chunkSize: number
  totalChunks: number
  uploaded: number[]
  courseId?: string
  uploaderId?: string
  storageObjectKey?: string
  createdAt: string
  updatedAt: string
}

async function ensureDir(p: string) {
  await fs.promises.mkdir(p, { recursive: true })
}

async function readManifest(uploadId: string): Promise<UploadManifest> {
  const raw = await fs.promises.readFile(manifestPath(uploadId), 'utf-8')
  return JSON.parse(raw) as UploadManifest
}

async function writeManifest(m: UploadManifest) {
  await ensureDir(dirFor(m.uploadId))
  await fs.promises.writeFile(manifestPath(m.uploadId), JSON.stringify(m, null, 2), 'utf-8')
}

function chooseChunkSize(target: UploadTarget, fileSize: number) {
  const base = target === 'microcourse' ? 8 * 1024 * 1024 : 4 * 1024 * 1024
  if (fileSize <= 20 * 1024 * 1024) return Math.min(base, 2 * 1024 * 1024)
  if (fileSize <= 120 * 1024 * 1024) return base
  return target === 'microcourse' ? 12 * 1024 * 1024 : 6 * 1024 * 1024
}

async function uploadFileToStorage(params: { bucket: string; objectKey: string; filePath: string; contentType: string }) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || ''
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
  if (!supabaseUrl || !key) throw new Error('Supabase URL or Key is missing in environment variables.')

  const url = `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(params.bucket)}/${params.objectKey}`
  const body = await fs.promises.readFile(params.filePath)
  const r = await fetch(url, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${key}`,
      apikey: key,
      'content-type': params.contentType || 'application/octet-stream',
      'x-upsert': 'true',
    },
    body,
  })
  if (!r.ok) {
    const text = await r.text().catch(() => '')
    throw new Error(`storage upload failed: ${r.status} ${text}`)
  }

  const publicUrl = supabase.storage.from(params.bucket).getPublicUrl(params.objectKey).data.publicUrl
  return publicUrl
}

async function commitBookFromFile(params: {
  filePath: string
  fileName: string
  fileHash: string
  fileType: string
  fileSize: number
  courseId?: string
  uploaderId?: string
}) {
  const { data: existing } = await supabase.from('books').select('*').eq('file_hash', params.fileHash).maybeSingle()
  if (existing?.id) return { book: existing, fast: true }

  const parsedName = parseCourseNameFromFilename(params.fileName)
  const objectKey = `${Date.now()}-${params.fileName}`
  const fileUrl = await uploadFileToStorage({
    bucket: 'books',
    objectKey,
    filePath: params.filePath,
    contentType: params.fileType,
  })

  let parsedText = ''
  if (params.fileType === 'application/pdf' || params.fileName.toLowerCase().endsWith('.pdf')) {
    const buf = await fs.promises.readFile(params.filePath)
    const data = await pdf(buf)
    parsedText = data.text
  }

  const fileDisplayName = params.fileName.replace(/\.[^.]+$/, '') || params.fileName
  const { data: bookData, error: bookError } = await supabase
    .from('books')
    .insert({
      course_id: params.courseId || null,
      uploader_id: params.uploaderId || null,
      title: fileDisplayName,
      file_url: fileUrl,
      file_type: params.fileName.split('.').pop()?.toLowerCase() || 'pdf',
      file_size: params.fileSize,
      file_hash: params.fileHash,
      parsed_text: parsedText,
    })
    .select()
    .single()
  if (bookError) throw bookError

  await supabase.from('learning_courses').upsert({
    source_type: 'book',
    source_id: bookData.id,
    original_filename: params.fileName,
    normalized_title: parsedName.normalizedTitle || params.fileName,
    grade: parsedName.grade,
    subject: parsedName.subject,
    chapter: parsedName.chapter,
    date_text: parsedName.dateText,
    updated_at: new Date().toISOString(),
  })

  const extractedData = await extractTermsFromText(parsedText)
  const termsArray = Array.isArray(extractedData) ? extractedData : extractedData?.terms || []
  const termsToInsert = termsArray.map((t: Record<string, unknown>) => ({
    book_id: bookData.id,
    term_text: t.term || t.term_text,
    confidence: Number(t.confidence || 0.8),
    is_highlighted: Number(t.confidence || 0.8) >= 0.8,
  }))
  const { data: termsData, error: termsError } = await supabase.from('terms').insert(termsToInsert).select()
  if (termsError) throw termsError

  if (termsData?.length) {
    const explanationsToInsert = termsData.map((term: Record<string, unknown>, idx: number) => {
      const originalInfo = termsArray[idx]
      return {
        term_id: term.id,
        explanation_text: originalInfo?.explanation || '暂无详细解释',
        related_concepts: originalInfo?.related_concepts || [],
      }
    })
    await supabase.from('explanations').insert(explanationsToInsert)

    const tagSet = Array.from(new Set(termsData.map((t: Record<string, unknown>) => String(t.term_text || '')).filter(Boolean))).slice(0, 50)
    await supabase
      .from('learning_courses')
      .update({
        knowledge_tags: tagSet,
        difficulty_factor: Math.min(5, Math.max(1, Number((tagSet.length / 8).toFixed(2)))),
        updated_at: new Date().toISOString(),
      })
      .eq('source_type', 'book')
      .eq('source_id', bookData.id)

    await cacheSetJSON(
      `learning_course:book:${bookData.id}`,
      {
        sourceType: 'book',
        sourceId: bookData.id,
        title: parsedName.normalizedTitle || params.fileName,
        tags: tagSet,
      },
      86400,
    )
  }

  return { book: bookData, fast: false }
}

async function commitMicrocourseFromFile(params: {
  filePath: string
  fileName: string
  fileHash: string
  fileType: string
  fileSize: number
  courseId?: string
  uploaderId?: string
}) {
  const existing = await supabase.from('microcourse_jobs').select('id, title, status, progress').eq('file_hash', params.fileHash).maybeSingle()
  if (existing.data?.id) return { job: existing.data, fast: true, tmpToDelete: null as string | null }

  const parsedName = parseCourseNameFromFilename(params.fileName)
  const objectKey = `${Date.now()}-${params.fileName}`
  const fileUrl = await uploadFileToStorage({
    bucket: 'microcourse-videos',
    objectKey,
    filePath: params.filePath,
    contentType: params.fileType,
  })

  const { data: job, error: jobError } = await supabase
    .from('microcourse_jobs')
    .insert({
      title: parsedName.normalizedTitle || params.fileName,
      file_url: fileUrl,
      file_type: params.fileType,
      file_size: params.fileSize,
      file_hash: params.fileHash,
      status: 'queued',
      progress: 0,
    })
    .select('id, title, status, progress')
    .single()
  if (jobError) throw jobError

  await supabase.from('learning_courses').upsert({
    source_type: 'microcourse',
    source_id: job.id,
    original_filename: params.fileName,
    normalized_title: parsedName.normalizedTitle || params.fileName,
    grade: parsedName.grade,
    subject: parsedName.subject,
    chapter: parsedName.chapter,
    date_text: parsedName.dateText,
    updated_at: new Date().toISOString(),
  })

  return { job, fast: false, tmpToDelete: params.filePath }
}

async function mergeChunksToFile(uploadId: string, totalChunks: number, outPath: string) {
  await ensureDir(path.dirname(outPath))
  const out = fs.createWriteStream(outPath)
  for (let i = 0; i < totalChunks; i++) {
    const partPath = path.join(dirFor(uploadId), `${i}.part`)
    await new Promise<void>((resolve, reject) => {
      const stream = fs.createReadStream(partPath)
      stream.on('error', reject)
      stream.on('end', resolve)
      stream.pipe(out, { end: false })
    })
  }
  await new Promise<void>((resolve, reject) => {
    out.end(() => resolve())
    out.on('error', reject)
  })
}

router.post('/init', async (req, res) => {
  try {
    const body = initSchema.parse(req.body)
    const chunkSize = chooseChunkSize(body.target, body.fileSize)
    const totalChunks = Math.ceil(body.fileSize / chunkSize)

    if (body.target === 'book') {
      const { data: existing } = await supabase.from('books').select('id, title, file_url, created_at').eq('file_hash', body.fileHash).maybeSingle()
      if (existing?.id) {
        return res.status(200).json({
          success: true,
          data: { fast: true, existing },
        })
      }
    }
    if (body.target === 'microcourse') {
      const existing = await supabase.from('microcourse_jobs').select('id, status, progress').eq('file_hash', body.fileHash).maybeSingle()
      if (existing.data?.id) {
        return res.status(200).json({
          success: true,
          data: { fast: true, existing: existing.data },
        })
      }
    }

    const uploadId = crypto.randomUUID()
    const m: UploadManifest = {
      uploadId,
      target: body.target,
      fileName: body.fileName,
      fileSize: body.fileSize,
      fileHash: body.fileHash,
      fileType: body.fileType,
      chunkSize,
      totalChunks,
      uploaded: [],
      courseId: body.courseId,
      uploaderId: body.uploaderId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    await writeManifest(m)

    res.status(200).json({
      success: true,
      data: {
        uploadId,
        chunkSize,
        totalChunks,
        uploaded: [],
      },
    })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.get('/status', async (req, res) => {
  try {
    const uploadId = typeof req.query.uploadId === 'string' ? req.query.uploadId : ''
    if (!uploadId) return res.status(400).json({ success: false, error: 'uploadId is required' })
    const m = await readManifest(uploadId)
    res.status(200).json({
      success: true,
      data: {
        uploadId: m.uploadId,
        chunkSize: m.chunkSize,
        totalChunks: m.totalChunks,
        uploaded: m.uploaded,
        fileName: m.fileName,
        fileSize: m.fileSize,
        fileType: m.fileType,
        target: m.target,
      },
    })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

const chunkUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } })

router.post('/chunk', chunkUpload.single('chunk'), async (req, res) => {
  try {
    const uploadId = String(req.body?.uploadId || '')
    const index = Number(req.body?.index)
    const total = Number(req.body?.total)
    if (!uploadId) return res.status(400).json({ success: false, error: 'uploadId is required' })
    if (!Number.isInteger(index) || index < 0) return res.status(400).json({ success: false, error: 'index is invalid' })
    if (!Number.isInteger(total) || total <= 0) return res.status(400).json({ success: false, error: 'total is invalid' })
    if (!req.file?.buffer) return res.status(400).json({ success: false, error: 'chunk is required' })

    const m = await readManifest(uploadId)
    if (m.totalChunks !== total) {
      return res.status(400).json({ success: false, error: 'totalChunks mismatch' })
    }
    await ensureDir(dirFor(uploadId))
    const p = path.join(dirFor(uploadId), `${index}.part`)
    await fs.promises.writeFile(p, req.file.buffer)

    if (!m.uploaded.includes(index)) m.uploaded.push(index)
    m.uploaded.sort((a, b) => a - b)
    m.updatedAt = new Date().toISOString()
    await writeManifest(m)

    res.status(200).json({ success: true, data: { uploaded: m.uploaded } })
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

router.post('/complete', async (req, res) => {
  try {
    const body = completeSchema.parse(req.body)
    const m = await readManifest(body.uploadId)
    if (m.uploaded.length < m.totalChunks) {
      return res.status(400).json({ success: false, error: 'chunks not complete' })
    }
    for (let i = 0; i < m.totalChunks; i++) {
      const p = path.join(dirFor(m.uploadId), `${i}.part`)
      const ok = await fs.promises
        .stat(p)
        .then((s) => s.isFile() && s.size > 0)
        .catch(() => false)
      if (!ok) return res.status(400).json({ success: false, error: `missing chunk ${i}` })
    }

    const mergedPath = path.join(dirFor(m.uploadId), 'merged')
    await mergeChunksToFile(m.uploadId, m.totalChunks, mergedPath)

    if (m.target === 'book') {
      const { book, fast } = await commitBookFromFile({
        filePath: mergedPath,
        fileName: m.fileName,
        fileHash: m.fileHash,
        fileType: m.fileType,
        fileSize: m.fileSize,
        courseId: m.courseId,
        uploaderId: m.uploaderId,
      })

      const eventCourseId = m.courseId || book.id
      const eventUserId = m.uploaderId || 'anonymous'
      const uploadTime = new Date().toISOString()
      const resourceEvent = {
        fileName: m.fileName,
        fileType: m.fileType,
        uploadTime,
        userId: eventUserId,
        courseId: String(eventCourseId),
      }
      const persisted = await persistResourceUploaded(resourceEvent)
      if (!persisted.ok) logError('resource_uploaded_persist_failed', null, { courseId: String(eventCourseId) })
      emitResourceUploaded(resourceEvent)

      await fs.promises.rm(dirFor(m.uploadId), { recursive: true, force: true })
      return res.status(200).json({ success: true, data: book, meta: { fast } })
    }

    const { job, fast, tmpToDelete } = await commitMicrocourseFromFile({
      filePath: mergedPath,
      fileName: m.fileName,
      fileHash: m.fileHash,
      fileType: m.fileType,
      fileSize: m.fileSize,
      courseId: m.courseId,
      uploaderId: m.uploaderId,
    })

    const eventCourseId = m.courseId || job.id
    const eventUserId = m.uploaderId || 'anonymous'
    const uploadTime = new Date().toISOString()
    const resourceEvent = {
      fileName: m.fileName,
      fileType: m.fileType,
      uploadTime,
      userId: eventUserId,
      courseId: String(eventCourseId),
    }
    const persisted = await persistResourceUploaded(resourceEvent)
    if (!persisted.ok) logError('resource_uploaded_persist_failed', null, { courseId: String(eventCourseId) })
    emitResourceUploaded(resourceEvent)

    res.status(200).json({ success: true, data: job, meta: { fast } })

    if (!fast && tmpToDelete) {
      setImmediate(async () => {
        const id = job.id
        const updateJob = async (patch: Record<string, unknown>) => {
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
        const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'microcourse-chunk-'))
        const videoPath = path.join(tmpDir, 'video')
        try {
          await updateJob({ status: 'extracting_audio', progress: 10 })
          await fs.promises.copyFile(tmpToDelete, videoPath)

          const { tmpDir: audioTmp, wavPath } = await extractAudioToWav(videoPath)
          await updateJob({ status: 'transcribing', progress: 35 })

          const t = await transcribeAudio(wavPath)
          if (!t.transcript) {
            await updateJob({ status: 'failed', progress: 100, error_message: t.meta?.reason || '转写失败', transcript_meta: t.meta })
            await fs.promises.rm(audioTmp, { recursive: true, force: true })
            return
          }
          await updateJob({ transcript: t.transcript, transcript_meta: t.meta, status: 'analyzing', progress: 60 })

          const graph = await zhipuGenerateLogicGraph(t.transcript)
          const tags = Array.from(new Set((graph?.nodes || []).map((n: Record<string, unknown>) => String(n.label || '')).filter(Boolean))).slice(0, 50)
          await updateJob({ graph_json: graph, status: 'succeeded', progress: 100 })
          await supabase
            .from('learning_courses')
            .update({
              knowledge_tags: tags,
              difficulty_factor: Math.min(5, Math.max(1, Number((tags.length / 8).toFixed(2)))),
              updated_at: new Date().toISOString(),
            })
            .eq('source_type', 'microcourse')
            .eq('source_id', id)
          await cacheSetJSON(
            `learning_course:microcourse:${id}`,
            { sourceType: 'microcourse', sourceId: id, title: job.title || m.fileName, tags },
            86400,
          )
          await fs.promises.rm(audioTmp, { recursive: true, force: true })
        } catch (e) {
          await updateJob({ status: 'failed', progress: 100, error_message: e instanceof Error ? e.message : String(e) })
        } finally {
          await fs.promises.rm(tmpDir, { recursive: true, force: true })
          await fs.promises.rm(dirFor(m.uploadId), { recursive: true, force: true }).catch(() => {})
        }
      })
    } else {
      await fs.promises.rm(dirFor(m.uploadId), { recursive: true, force: true })
    }
  } catch (e) {
    res.status(500).json({ success: false, error: e instanceof Error ? e.message : String(e) })
  }
})

export default router
