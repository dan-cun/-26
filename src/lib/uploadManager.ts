export type UploadTarget = 'book' | 'microcourse'

export type UploadTaskStatus =
  | 'queued'
  | 'hashing'
  | 'checking'
  | 'uploading'
  | 'paused'
  | 'completed'
  | 'error'

export type UploadTask = {
  taskId: string
  target: UploadTarget
  fileName: string
  fileType: string
  fileSize: number
  fileHash: string | null
  status: UploadTaskStatus
  progress: number
  speedBps: number
  uploadedBytes: number
  chunkSize: number
  totalChunks: number
  uploadedChunks: number[]
  uploadId: string | null
  courseId?: string
  uploaderId?: string
  message?: string
  resultId?: string
  fast?: boolean
  updatedAt: number
  createdAt: number
}

type PersistedTask = Omit<UploadTask, 'speedBps'>

const STORAGE_KEY = 'upload_tasks_v1'

function now() {
  return Date.now()
}

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n))
}

function randomId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
}

async function sha256Hex(file: File) {
  const buf = await file.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', buf)
  const bytes = Array.from(new Uint8Array(digest))
  return bytes.map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function maybeGzip(file: File) {
  const type = (file.type || '').toLowerCase()
  const compressible =
    type.startsWith('text/') ||
    type.includes('json') ||
    type.includes('xml') ||
    type.includes('csv') ||
    type.includes('javascript')
  if (!compressible) return file
  if (file.size < 256 * 1024) return file
  if (typeof CompressionStream === 'undefined') return file
  try {
    const gzStream = file.stream().pipeThrough(new CompressionStream('gzip'))
    const gzBlob = await new Response(gzStream).blob()
    return new File([gzBlob], `${file.name}.gz`, { type: 'application/gzip' })
  } catch {
    return file
  }
}

class SimpleEmitter {
  private listeners = new Set<() => void>()
  subscribe(fn: () => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  emit() {
    this.listeners.forEach((fn) => fn())
  }
}

export class UploadManager {
  private emitter = new SimpleEmitter()
  private tasks = new Map<string, UploadTask>()
  private files = new Map<string, File>()
  private controllers = new Map<string, AbortController>()
  private lastPersistAt = 0

  constructor() {
    this.restore()
  }

  subscribe(fn: () => void) {
    return this.emitter.subscribe(fn)
  }

  list(target?: UploadTarget) {
    const arr = Array.from(this.tasks.values())
    return target ? arr.filter((t) => t.target === target) : arr
  }

  get(taskId: string) {
    return this.tasks.get(taskId) || null
  }

  attachFile(taskId: string, file: File) {
    this.files.set(taskId, file)
    this.touch(taskId, { message: '已绑定文件，可继续上传', status: 'paused' })
  }

  createFromFile(file: File, target: UploadTarget, opts?: { courseId?: string; uploaderId?: string }) {
    const taskId = randomId('up')
    const task: UploadTask = {
      taskId,
      target,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      fileSize: file.size,
      fileHash: null,
      status: 'queued',
      progress: 0,
      speedBps: 0,
      uploadedBytes: 0,
      chunkSize: 0,
      totalChunks: 0,
      uploadedChunks: [],
      uploadId: null,
      courseId: opts?.courseId,
      uploaderId: opts?.uploaderId,
      message: '等待开始',
      updatedAt: now(),
      createdAt: now(),
    }
    this.tasks.set(taskId, task)
    this.files.set(taskId, file)
    this.persistSoon(true)
    this.emitter.emit()
    return taskId
  }

  pause(taskId: string) {
    const c = this.controllers.get(taskId)
    if (c) c.abort()
    this.controllers.delete(taskId)
    this.touch(taskId, { status: 'paused', message: '已暂停' })
  }

  cancel(taskId: string) {
    const c = this.controllers.get(taskId)
    if (c) c.abort()
    this.controllers.delete(taskId)
    this.tasks.delete(taskId)
    this.files.delete(taskId)
    this.persistSoon(true)
    this.emitter.emit()
  }

  async start(taskId: string) {
    const task = this.tasks.get(taskId)
    if (!task) return
    let file = this.files.get(taskId)
    if (!file) {
      this.touch(taskId, { status: 'paused', message: '需要重新选择本地文件才能继续' })
      return
    }
    if (task.status === 'uploading') return

    const controller = new AbortController()
    this.controllers.set(taskId, controller)

    try {
      const processed = await maybeGzip(file)
      if (processed !== file) {
        file = processed
        this.files.set(taskId, processed)
        this.touch(taskId, { fileName: processed.name, fileType: processed.type || task.fileType, fileSize: processed.size, message: '已压缩预处理，开始上传' })
      }
      this.touch(taskId, { status: 'hashing', message: '计算文件指纹中…', progress: clamp(task.progress, 0, 5) })
      const hash = await sha256Hex(file)
      this.touch(taskId, { fileHash: hash, status: 'checking', message: '秒传校验中…', progress: 6 })

      const latest = this.tasks.get(taskId) || task
      const canResume = Boolean(latest.uploadId && latest.chunkSize > 0 && latest.totalChunks > 0 && latest.fileHash && latest.fileHash === hash)
      if (canResume) {
        try {
          const statusResp = await this.withTimeout(
            fetch(`/api/uploads/status?uploadId=${encodeURIComponent(String(latest.uploadId))}`, {
              method: 'GET',
              signal: controller.signal,
            }),
            15000,
            controller,
          )
          const statusJson = await statusResp.json()
          if (statusJson?.success) {
            const uploadedChunks = Array.isArray(statusJson.data?.uploaded)
              ? statusJson.data.uploaded.map((n: unknown) => Number(n)).filter((n) => Number.isFinite(n))
              : []
            this.touch(taskId, {
              status: 'uploading',
              message: '断点续传中…',
              uploadedChunks,
              progress: Math.max(8, task.progress),
            })
            await this.uploadChunks(taskId, controller)
            this.touch(taskId, { message: '合并并提交中…', progress: 96 })
            const completeResp = await this.withTimeout(
              fetch('/api/uploads/complete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ uploadId: latest.uploadId }),
                signal: controller.signal,
              }),
              600000,
              controller,
            )
            const completed = await completeResp.json()
            if (!completed?.success) throw new Error(completed?.error || '提交失败')
            const resultId = String(completed?.data?.id || completed?.data?.bookId || completed?.data?.jobId || '')
            this.touch(taskId, {
              status: 'completed',
              progress: 100,
              message: completed?.meta?.fast ? '秒传成功，已匹配历史结果' : '上传完成',
              resultId,
              fast: Boolean(completed?.meta?.fast),
            })
            return
          }
        } catch { /* noop */ }
      }

      const initResp = await this.withTimeout(
        fetch('/api/uploads/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            target: task.target,
            fileName: file.name,
            fileSize: file.size,
            fileHash: hash,
            fileType: file.type || 'application/octet-stream',
            courseId: task.courseId,
            uploaderId: task.uploaderId,
          }),
          signal: controller.signal,
        }),
        20000,
        controller,
      )
      const init = await initResp.json()
      if (!init?.success) throw new Error(init?.error || '初始化上传失败')

      if (init?.data?.fast && init?.data?.existing?.id) {
        const existingId = String(init.data.existing.id)
        this.touch(taskId, {
          status: 'completed',
          progress: 100,
          message: '秒传成功，已匹配历史结果',
          resultId: existingId,
          fast: true,
        })
        return
      }

      const uploadId = String(init.data.uploadId)
      const chunkSize = Number(init.data.chunkSize)
      const totalChunks = Number(init.data.totalChunks)
      const uploadedChunks = Array.isArray(init.data.uploaded) ? init.data.uploaded.map((n: unknown) => Number(n)).filter((n) => Number.isFinite(n)) : []

      this.touch(taskId, {
        status: 'uploading',
        uploadId,
        chunkSize,
        totalChunks,
        uploadedChunks,
        progress: 8,
        message: '分片上传中…',
      })

      await this.uploadChunks(taskId, controller)

      this.touch(taskId, { message: '合并并提交中…', progress: 96 })
      const completeResp = await this.withTimeout(
        fetch('/api/uploads/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uploadId }),
          signal: controller.signal,
        }),
        600000,
        controller,
      )
      const completed = await completeResp.json()
      if (!completed?.success) throw new Error(completed?.error || '提交失败')

      const resultId = String(completed?.data?.id || completed?.data?.bookId || completed?.data?.jobId || '')
      this.touch(taskId, {
        status: 'completed',
        progress: 100,
        message: completed?.meta?.fast ? '秒传成功，已匹配历史结果' : '上传完成',
        resultId,
        fast: Boolean(completed?.meta?.fast),
      })
    } catch (e) {
      if (controller.signal.aborted) return
      this.touch(taskId, { status: 'error', message: e instanceof Error ? e.message : '上传失败' })
    } finally {
      this.controllers.delete(taskId)
    }
  }

  async resume(taskId: string) {
    const task = this.tasks.get(taskId)
    if (!task) return
    if (task.status === 'completed') return
    const file = this.files.get(taskId)
    if (!file) {
      this.touch(taskId, { status: 'paused', message: '请选择同一个文件以继续' })
      return
    }
    await this.start(taskId)
  }

  private async uploadChunks(taskId: string, controller: AbortController) {
    const task = this.tasks.get(taskId)
    const file = this.files.get(taskId)
    if (!task || !file) throw new Error('task missing')
    if (!task.uploadId) throw new Error('uploadId missing')

    const concurrency = 4
    const total = task.totalChunks
    const uploaded = new Set<number>(task.uploadedChunks)
    const chunkSize = task.chunkSize

    let completedBytes = uploaded.size * chunkSize
    const startedAt = now()

    const nextIndex = () => {
      for (let i = 0; i < total; i++) {
        if (!uploaded.has(i)) return i
      }
      return -1
    }

    const uploadOne = async () => {
      while (!controller.signal.aborted) {
        const idx = nextIndex()
        if (idx < 0) return
        const start = idx * chunkSize
        const end = Math.min(file.size, start + chunkSize)
        const blob = file.slice(start, end)
        const ok = await this.retry(async () => {
          const form = new FormData()
          form.append('uploadId', String(task.uploadId))
          form.append('index', String(idx))
          form.append('total', String(total))
          form.append('chunk', blob, `${task.fileName}.part${idx}`)
          const r = await this.withTimeout(
            fetch('/api/uploads/chunk', {
              method: 'POST',
              body: form,
              signal: controller.signal,
            }),
            60000,
            controller,
          )
          const j = await r.json().catch(() => null)
          if (!j?.success) throw new Error(j?.error || 'chunk upload failed')
          return true
        }, 5)
        if (!ok) throw new Error('chunk upload failed')
        uploaded.add(idx)
        completedBytes += end - start

        const elapsed = Math.max(1, now() - startedAt)
        const speedBps = (completedBytes * 1000) / elapsed
        const progress = 8 + Math.round((uploaded.size / total) * 86)
        this.touch(taskId, {
          uploadedChunks: Array.from(uploaded).sort((a, b) => a - b),
          uploadedBytes: completedBytes,
          speedBps,
          progress,
          message: `上传中… ${Math.round(speedBps / 1024 / 1024)} MB/s`,
        })
      }
    }

    await Promise.all(Array.from({ length: concurrency }).map(() => uploadOne()))
  }

  private async retry<T>(fn: () => Promise<T>, times: number) {
    let lastErr: unknown
    for (let i = 0; i < times; i++) {
      try {
        return await fn()
      } catch (e) {
        lastErr = e
        const backoff = Math.min(4000, 300 * Math.pow(2, i))
        await new Promise((r) => setTimeout(r, backoff + Math.random() * 120))
      }
    }
    throw lastErr
  }

  private async withTimeout<T>(p: Promise<T>, ms: number, controller: AbortController) {
    const t = setTimeout(() => controller.abort(), ms)
    try {
      return await p
    } finally {
      clearTimeout(t)
    }
  }

  private touch(taskId: string, patch: Partial<UploadTask>) {
    const prev = this.tasks.get(taskId)
    if (!prev) return
    const next: UploadTask = {
      ...prev,
      ...patch,
      progress: typeof patch.progress === 'number' ? clamp(patch.progress, 0, 100) : prev.progress,
      updatedAt: now(),
    }
    this.tasks.set(taskId, next)
    this.persistSoon()
    this.emitter.emit()
  }

  private persistSoon(force = false) {
    const t = now()
    if (!force && t - this.lastPersistAt < 500) return
    this.lastPersistAt = t
    const arr: PersistedTask[] = Array.from(this.tasks.values()).map((x) => {
      const { speedBps: _, ...rest } = x
      void _
      return rest
    })
    localStorage.setItem(STORAGE_KEY, JSON.stringify(arr))
  }

  private restore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const arr = JSON.parse(raw) as PersistedTask[]
      if (!Array.isArray(arr)) return
      arr.forEach((t) => {
        const task: UploadTask = {
          ...t,
          speedBps: 0,
          status: t.status === 'uploading' || t.status === 'hashing' || t.status === 'checking' ? 'paused' : t.status,
          message: t.status === 'completed' ? t.message : '已恢复任务，选择文件可继续',
        }
        this.tasks.set(task.taskId, task)
      })
    } catch {
      return
    }
  }
}

let singleton: UploadManager | null = null
export function getUploadManager() {
  if (!singleton) singleton = new UploadManager()
  return singleton
}
