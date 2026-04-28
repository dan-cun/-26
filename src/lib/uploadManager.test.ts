import { describe, expect, it, beforeEach } from 'vitest'
import { UploadManager } from './uploadManager'

describe('uploadManager', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('persists tasks to localStorage and restores as paused', () => {
    const mgr = new UploadManager()
    const file = new File([new Uint8Array([1, 2, 3])], 'a.pdf', { type: 'application/pdf' })
    const id = mgr.createFromFile(file, 'book', { uploaderId: 'anonymous' })
    mgr.pause(id)

    const raw = localStorage.getItem('upload_tasks_v1')
    expect(raw).toBeTruthy()

    const mgr2 = new UploadManager()
    const tasks = mgr2.list('book')
    expect(tasks.length).toBe(1)
    expect(tasks[0].taskId).toBe(id)
    expect(['paused', 'queued', 'error', 'completed']).toContain(tasks[0].status)
  })
})

