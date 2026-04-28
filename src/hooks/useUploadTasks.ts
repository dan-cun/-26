import { useEffect, useState } from 'react'
import { getUploadManager, type UploadTarget, type UploadTask } from '@/lib/uploadManager'

export function useUploadTasks(target?: UploadTarget) {
  const mgr = getUploadManager()
  const [tasks, setTasks] = useState<UploadTask[]>(() => mgr.list(target))

  useEffect(() => {
    setTasks(mgr.list(target))
    const unsubscribe = mgr.subscribe(() => {
      setTasks(mgr.list(target))
    })
    return () => {
      unsubscribe()
    }
  }, [mgr, target])

  return {
    tasks,
    manager: mgr,
  }
}
