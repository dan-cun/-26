import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload as UploadIcon, X, FileText, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';
import PromptModal from '@/components/PromptModal';
import { useUploadTasks } from '@/hooks/useUploadTasks';

export default function Upload() {
  const [isDragging, setIsDragging] = useState(false);
  const [showOverwriteModal, setShowOverwriteModal] = useState(false);
  const [pendingIncomingFiles, setPendingIncomingFiles] = useState<FileList | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<string>(() => sessionStorage.getItem('assist_learn_course') || 'all');
  const [selectedSubject, setSelectedSubject] = useState<string>(() => sessionStorage.getItem('assist_learn_subject') || 'general');
  const { tasks, manager } = useUploadTasks('book');
  const [resumeTaskId, setResumeTaskId] = useState<string>('');
  const notifiedRef = useRef<Set<string>>(new Set());

  const courseIdOrUndef = useMemo(() => {
    const v = String(selectedCourse || '');
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v) ? v : undefined;
  }, [selectedCourse]);

  useEffect(() => {
    for (const t of tasks) {
      if (t.status !== 'completed') continue;
      if (!t.resultId) continue;
      if (notifiedRef.current.has(t.taskId)) continue;
      notifiedRef.current.add(t.taskId);

      const reuploadSessionId = sessionStorage.getItem('assist_learn_reupload_session_id');
      if (reuploadSessionId) {
        window.dispatchEvent(
          new CustomEvent('assist_learn_pdf_reupload', {
            detail: { sessionId: reuploadSessionId, bookId: t.resultId },
          }),
        );
        (window as unknown as { dataLayer?: Array<Record<string, unknown>> }).dataLayer?.push?.({
          event: 'assist_learn_pdf_reupload',
          sessionId: reuploadSessionId,
          bookId: t.resultId,
        });
        sessionStorage.removeItem('assist_learn_reupload_session_id');
      }
    }
  }, [tasks]);

  const onDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleFiles = useCallback((incomingFiles: FileList | null) => {
    if (!incomingFiles) return;

    if (tasks.length > 0) {
      setPendingIncomingFiles(incomingFiles);
      setShowOverwriteModal(true);
      return;
    }

    Array.from(incomingFiles).forEach((file) => {
      const taskId = manager.createFromFile(file, 'book', { courseId: courseIdOrUndef, uploaderId: 'anonymous' });
      manager.start(taskId);
    });
  }, [tasks.length, manager, courseIdOrUndef]);

  const confirmOverwriteUpload = () => {
    if (!pendingIncomingFiles) return;

    tasks.forEach((t) => manager.cancel(t.taskId));
    Array.from(pendingIncomingFiles).forEach((file) => {
      const taskId = manager.createFromFile(file, 'book', { courseId: courseIdOrUndef, uploaderId: 'anonymous' });
      manager.start(taskId);
    });

    setPendingIncomingFiles(null);
    setShowOverwriteModal(false);
  };

  const cancelOverwriteUpload = () => {
    setPendingIncomingFiles(null);
    setShowOverwriteModal(false);
  };

  const updateCourse = (value: string) => {
    setSelectedCourse(value);
    sessionStorage.setItem('assist_learn_course', value);
  };

  const updateSubject = (value: string) => {
    setSelectedSubject(value);
    sessionStorage.setItem('assist_learn_subject', value);
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const removeFile = (id: string) => {
    manager.cancel(id);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <PromptModal
        open={showOverwriteModal}
        title="覆盖上传确认"
        onConfirm={confirmOverwriteUpload}
        onCancel={cancelOverwriteUpload}
      >
        当前已有上传队列。是否覆盖当前队列并使用新选择的文件？
      </PromptModal>

      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold text-gray-900">上传学习资料</h1>
        <p className="text-gray-500">支持 PDF、EPUB、MOBI 格式，单文件不超过 100MB</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3">
          <div className="text-xs text-gray-500 mb-1">课程</div>
          <select
            className="w-full bg-transparent outline-none text-sm"
            value={selectedCourse}
            onChange={(e) => updateCourse(e.target.value)}
          >
            <option value="all">全部课程</option>
            <option value="security">网络安全</option>
            <option value="math">数学提升</option>
            <option value="physics">物理实验</option>
          </select>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3">
          <div className="text-xs text-gray-500 mb-1">学科</div>
          <select
            className="w-full bg-transparent outline-none text-sm"
            value={selectedSubject}
            onChange={(e) => updateSubject(e.target.value)}
          >
            <option value="general">通识</option>
            <option value="cs">计算机</option>
            <option value="science">理科</option>
            <option value="humanity">文科</option>
          </select>
        </div>
      </div>

      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={cn(
          "relative border-2 border-dashed rounded-2xl p-12 transition-all flex flex-col items-center justify-center space-y-4 cursor-pointer",
          isDragging 
            ? "border-[#3A7BFF] bg-blue-50/50" 
            : "border-gray-200 bg-white hover:border-gray-300"
        )}
        onClick={() => document.getElementById('fileInput')?.click()}
      >
        <input
          id="fileInput"
          type="file"
          className="hidden"
          multiple
          accept=".pdf,.epub,.mobi"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <input
          id="resumeInput"
          type="file"
          className="hidden"
          accept=".pdf,.epub,.mobi"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f || !resumeTaskId) return;
            const t = manager.get(resumeTaskId);
            if (!t) return;
            if (f.name !== t.fileName || f.size !== t.fileSize) {
              alert('请选择同一个文件（文件名和大小需一致）');
              return;
            }
            manager.attachFile(resumeTaskId, f);
            manager.start(resumeTaskId);
          }}
        />
        <div className="w-16 h-16 bg-blue-50 text-[#3A7BFF] rounded-full flex items-center justify-center">
          <UploadIcon size={32} />
        </div>
        <div className="text-center">
          <p className="text-lg font-medium text-gray-700">点击或拖拽文件到这里上传</p>
          <p className="text-sm text-gray-400 mt-1">上传过程将自动进行 AI 术语解析</p>
        </div>
      </div>

      {tasks.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
            <h2 className="font-semibold text-gray-700">上传队列 ({tasks.length})</h2>
            <button 
              onClick={() => tasks.forEach((t) => manager.cancel(t.taskId))}
              className="text-sm text-gray-500 hover:text-red-500 transition-colors"
            >
              清空全部
            </button>
          </div>
          <div className="divide-y divide-gray-50">
            {tasks.map((t) => (
              <div key={t.taskId} className="p-6 flex items-start space-x-4">
                <div className="bg-orange-50 text-orange-500 p-3 rounded-xl">
                  <FileText size={24} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-medium text-gray-900 truncate pr-4">{t.fileName}</h3>
                      <p className="text-xs text-gray-400">{(t.fileSize / (1024 * 1024)).toFixed(2)} MB</p>
                    </div>
                    <button 
                      onClick={() => removeFile(t.taskId)}
                      className="text-gray-400 hover:text-gray-600 transition-colors"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                      <div 
                        className={cn(
                          "h-full transition-all duration-300",
                          t.status === 'completed' ? "bg-green-500" : t.status === 'error' ? "bg-red-500" : "bg-[#3A7BFF]"
                        )}
                        style={{ width: `${t.progress}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <div className="flex items-center space-x-1">
                        {(t.status === 'hashing' || t.status === 'checking') && (
                          <>
                            <Loader2 size={12} className="animate-spin text-[#3A7BFF]" />
                            <span className="text-gray-500">{t.message || '准备中…'}</span>
                          </>
                        )}
                        {t.status === 'uploading' && (
                          <>
                            <Loader2 size={12} className="animate-spin text-[#3A7BFF]" />
                            <span className="text-gray-500">{t.message || `正在上传... ${Math.round(t.progress)}%`}</span>
                          </>
                        )}
                        {t.status === 'paused' && (
                          <>
                            <AlertCircle size={12} className="text-amber-500" />
                            <span className="text-amber-700">{t.message || '已暂停'}</span>
                          </>
                        )}
                        {t.status === 'completed' && (
                          <>
                            <CheckCircle2 size={12} className="text-green-500" />
                            <span className="text-green-600 font-medium">{t.message || '上传完成'}</span>
                          </>
                        )}
                        {t.status === 'error' && (
                          <>
                            <AlertCircle size={12} className="text-red-500" />
                            <span className="text-red-500">{t.message || '上传失败，请重试'}</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        {t.status === 'paused' && (
                          <button
                            className="text-[#3A7BFF] font-medium hover:underline"
                            onClick={() => {
                              setResumeTaskId(t.taskId);
                              document.getElementById('resumeInput')?.click();
                            }}
                          >
                            继续
                          </button>
                        )}
                        {t.status === 'error' && (
                          <button
                            className="text-[#3A7BFF] font-medium hover:underline"
                            onClick={() => manager.start(t.taskId)}
                          >
                            重试
                          </button>
                        )}
                      </div>
                      {t.status === 'completed' && t.resultId && (
                        <div className="flex items-center gap-3">
                          <Link 
                            to={`/reader/${t.resultId}`}
                            state={{ startLearning: true }}
                            className="text-[#3A7BFF] font-medium hover:underline"
                          >
                            立即学习
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
