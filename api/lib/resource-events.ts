import { EventEmitter } from 'node:events'
import { supabase } from './supabase.js'
import { logError } from './logger.js'

export type ResourceUploadedEvent = {
  fileName: string
  fileType: string
  uploadTime: string
  userId: string
  courseId: string
}

const emitter = new EventEmitter()
emitter.setMaxListeners(200)

export function emitResourceUploaded(event: ResourceUploadedEvent) {
  emitter.emit('resource:uploaded', event)
}

export function onResourceUploaded(handler: (event: ResourceUploadedEvent) => void) {
  emitter.on('resource:uploaded', handler)
  return () => emitter.off('resource:uploaded', handler)
}

export async function persistResourceUploaded(event: ResourceUploadedEvent) {
  try {
    const { error } = await supabase.rpc('apply_resource_upload_event', {
      p_file_name: event.fileName,
      p_file_type: event.fileType,
      p_upload_time: event.uploadTime,
      p_user_id: event.userId,
      p_course_id: event.courseId,
    })
    if (!error) return { ok: true, degraded: false }

    const msg = String(((error as unknown) as Record<string, unknown>)?.message || '')
    const missingFn = msg.toLowerCase().includes('apply_resource_upload_event') && msg.toLowerCase().includes('function')
    if (!missingFn) {
      logError('persist_resource_uploaded_rpc_failed', error, { courseId: event.courseId })
      return { ok: false, degraded: true }
    }

    const uploadTime = event.uploadTime
    const courseId = event.courseId
    const userId = event.userId
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courseId)
    if (isUuid) {
      const { data: c } = await supabase.from('courses').select('resource_count').eq('id', courseId).maybeSingle()
      await supabase
        .from('courses')
        .update({
          last_resource_at: uploadTime,
          resource_count: Number((c as Record<string, unknown> | null)?.resource_count || 0) + 1,
          updated_at: uploadTime,
        })
        .eq('id', courseId)
    }

    await supabase
      .from('course_runtime_stats')
      .upsert(
        {
          course_id: courseId,
          last_resource_at: uploadTime,
          updated_at: uploadTime,
        },
        { onConflict: 'course_id' },
      )
    const { data: stat } = await supabase.from('course_runtime_stats').select('*').eq('course_id', courseId).maybeSingle()
    await supabase
      .from('course_runtime_stats')
      .update({
        resource_count: Number((stat as Record<string, unknown> | null)?.resource_count || 0) + 1,
        last_resource_at: uploadTime,
        updated_at: uploadTime,
      })
      .eq('course_id', courseId)

    await supabase.from('operation_logs').insert({
      action: 'resource:uploaded',
      actor_id: userId,
      course_id: courseId,
      payload: {
        fileName: event.fileName,
        fileType: event.fileType,
        uploadTime,
        userId,
        courseId,
      },
    })

    return { ok: true, degraded: true }
  } catch (e) {
    logError('persist_resource_uploaded_failed', e, { courseId: event.courseId })
    return { ok: false, degraded: true }
  }
}
