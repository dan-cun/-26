import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Maximize2, ExternalLink, Loader2, Bot, X, MessageSquare, RotateCcw } from 'lucide-react';
import PromptModal from '@/components/PromptModal';
import AnswerDisplay, { formatAnswerText } from '@/components/AnswerDisplay';
import { highlightTerms } from '@/lib/highlightTerms';

interface Term {
  id: string;
  term_text: string;
  confidence: number;
  explanation: string;
}

export default function Reader() {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [book, setBook] = useState<{ parsed_text?: string; title?: string } | null>(null);
  const [terms, setTerms] = useState<Term[]>([]);
  const [loading, setLoading] = useState(true);
  const [hoveredTerm, setHoveredTerm] = useState<Term | null>(null);
  const [showReuploadConfirm, setShowReuploadConfirm] = useState(false);
  const [learningStatus, setLearningStatus] = useState<'idle' | 'running' | 'ended' | 'error'>('idle');
  const [sessionId, setSessionId] = useState<string>('');
  const [qaDrawerOpen, setQaDrawerOpen] = useState(false);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaSetId, setQaSetId] = useState('');
  const [qaQuestions, setQaQuestions] = useState<Array<{ id: string; question_type: string; stem: string; options?: string[] }>>([]);
  const [qaAnswers, setQaAnswers] = useState<Record<string, { text?: string; answers?: string[] }>>({});
  const [qaResult, setQaResult] = useState<{ total: number; full: number; score100: number; results: Array<{ questionId: string; score: number; fullScore: number; correctAnswer?: unknown; analysis_html?: string }> } | null>(null);
  const [qaSubmitting, setQaSubmitting] = useState(false);
  const [qaStartedAtByQ, setQaStartedAtByQ] = useState<Record<string, number>>({});
  const [expandLoading, setExpandLoading] = useState(false);
  const [expandLinks, setExpandLinks] = useState<Array<{ title: string; url: string }>>([]);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const getSessionScopedUserId = (sid: string) => {
    const base = localStorage.getItem('qa_user_id') || `u_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    localStorage.setItem('qa_user_id', base);
    return `${base}::${sid}`;
  };

  const startLearningSession = useCallback(() => {
    const sid = `assist_${bookId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    setSessionId(sid);
    setLearningStatus('running');
    sessionStorage.setItem(`assist_learn_session_${bookId}`, sid);
  }, [bookId]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        // 获取书籍详情
        const bookRes = await fetch(`/api/books/${bookId}`).then(r => r.json());
        if (bookRes.success) setBook(bookRes.data);

        // 获取该书的所有高亮术语
        const termsRes = await fetch(`/api/terms?bookId=${bookId}`).then(r => r.json());
        if (termsRes.success) {
          // 为每个术语获取解释
          const termsWithExplanations = await Promise.all(
            termsRes.data.map(async (t: { id: string }) => {
              const expRes = await fetch(`/api/terms/${t.id}`).then(r => r.json());
              return {
                ...t,
                explanation: expRes.data?.explanations?.[0]?.explanation_text || '暂无详细解释'
              };
            })
          );
          setTerms(termsWithExplanations);
        }
      } catch (err) {
        console.error('Fetch Data Error:', err);
      } finally {
        setLoading(false);
      }
    };

    if (bookId) fetchData();
  }, [bookId]);

  useEffect(() => {
    if (!bookId || loading) return;
    const navState = location.state as { startLearning?: boolean } | null;
    if (navState?.startLearning) {
      startLearningSession();
      return;
    }
    const existing = sessionStorage.getItem(`assist_learn_session_${bookId}`);
    if (existing) {
      setSessionId(existing);
      setLearningStatus('running');
    }
  }, [bookId, loading, location.state, startLearningSession]);

  const handleMouseEnter = (term: Term) => {
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredTerm(term);
    }, 150);
  };

  const handleMouseLeave = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hideTimeoutRef.current = setTimeout(() => {
      setHoveredTerm(null);
    }, 300);
  };

  const handleReuploadConfirm = () => {
    try {
      if (bookId) {
        sessionStorage.setItem('assist_learn_reupload_session_id', sessionId || `assist_${bookId}_${Date.now().toString(36)}`);
        sessionStorage.removeItem(`assist_learn_session_${bookId}`);
        sessionStorage.removeItem(`assist_learn_pdf_cache_${bookId}`);
        sessionStorage.removeItem(`assist_learn_parse_result_${bookId}`);
      }
      setLearningStatus('ended');
      setQaDrawerOpen(false);
      setBook(null);
      setTerms([]);
    } finally {
      setShowReuploadConfirm(false);
      navigate('/upload');
    }
  };

  const openQADrawer = async () => {
    if (!bookId || learningStatus !== 'running') return;
    setQaDrawerOpen(true);
    if (qaSetId || qaLoading) return;
    setQaLoading(true);
    try {
      const userId = getSessionScopedUserId(sessionId);
      const gen = await fetch('/api/qa/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceType: 'book', sourceId: bookId, userId, count: 5 }),
      }).then((r) => r.json());
      if (!gen?.success) throw new Error(gen?.error || '生成失败');
      const setId = gen.data.setId as string;
      setQaSetId(setId);
      const setRes = await fetch(`/api/qa/sets/${setId}`).then((r) => r.json());
      if (!setRes?.success) throw new Error(setRes?.error || '加载失败');
      setQaQuestions(setRes.data.questions || []);
    } catch (e) {
      setLearningStatus('error');
      console.error('[AssistLearn] QA drawer open failed:', e instanceof Error ? e.message : e);
    } finally {
      setQaLoading(false);
    }
  };

  const submitQA = async () => {
    if (!qaSetId || !bookId) return;
    setQaSubmitting(true);
    try {
      const userId = getSessionScopedUserId(sessionId);
      const answers = qaQuestions.map((q) => ({
        questionId: q.id,
        ...(qaAnswers[q.id] || {}),
        spentMs: Math.max(0, Date.now() - Number(qaStartedAtByQ[q.id] || Date.now())),
      }));
      const r = await fetch('/api/qa/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ setId: qaSetId, userId, sourceType: 'book', sourceId: bookId, answers }),
      }).then((x) => x.json());
      if (!r?.success) throw new Error(r?.error || '批改失败');
      setQaResult(r.data);
    } catch (e) {
      console.error('[AssistLearn] QA submit error:', e);
    } finally {
      setQaSubmitting(false);
    }
  };

  const openExpandLearning = async () => {
    if (!bookId) return;
    setExpandLoading(true);
    try {
      const r = await fetch(`/api/qa/expand?courseId=${encodeURIComponent(bookId)}`).then((x) => x.json());
      if (!r?.success) throw new Error(r?.error || '获取失败');
      setExpandLinks((r.data || []).slice(0, 3));
    } catch (e) {
      console.error('[AssistLearn] expand failed', e);
    } finally {
      setExpandLoading(false);
    }
  };

  const renderContent = () => {
    if (!book || !book.parsed_text) return null;
    return highlightTerms({
      text: book.parsed_text,
      terms,
      onEnter: handleMouseEnter,
      onLeave: handleMouseLeave,
    });
  };

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center space-y-4">
        <Loader2 className="animate-spin text-[#3A7BFF]" size={48} />
        <p className="text-gray-500 font-medium">AI 正在加载并渲染解析内容...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <PromptModal
        open={showReuploadConfirm}
        title="重新上传确认"
        onConfirm={handleReuploadConfirm}
        onCancel={() => setShowReuploadConfirm(false)}
        confirmText="确定重新上传"
        cancelText="取消"
      >
        确定放弃当前扫描结果并重新上传？
      </PromptModal>

      {/* Reader Toolbar */}
      <div className="h-12 border-b border-gray-100 flex items-center px-4 justify-between bg-gray-50/50 sticky top-0 z-30">
        <div className="flex items-center space-x-4">
          <button className="p-1.5 hover:bg-gray-200 rounded text-gray-500 transition-colors">
            <ChevronLeft size={20} />
          </button>
          <span className="text-sm font-medium text-gray-600">第 1 / 12 页</span>
          <button className="p-1.5 hover:bg-gray-200 rounded text-gray-500 transition-colors">
            <ChevronRight size={20} />
          </button>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => setShowReuploadConfirm(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white border border-gray-200 text-gray-600 hover:bg-gray-100 transition-colors"
          >
            <RotateCcw size={12} />
            重新上传
          </button>
          <button className="p-1.5 hover:bg-gray-200 rounded text-gray-500 transition-colors">
            <ZoomOut size={18} />
          </button>
          <span className="text-xs font-medium text-gray-500 w-12 text-center">100%</span>
          <button className="p-1.5 hover:bg-gray-200 rounded text-gray-500 transition-colors">
            <ZoomIn size={18} />
          </button>
          <div className="w-px h-4 bg-gray-300 mx-2" />
          <button className="p-1.5 hover:bg-gray-200 rounded text-gray-500 transition-colors">
            <Maximize2 size={18} />
          </button>
        </div>
      </div>

      {/* Reader Content Area */}
      <div className="flex-1 overflow-y-auto p-12 lg:p-16 relative">
        <div className="max-w-3xl mx-auto prose prose-slate prose-lg prose-blue">
          <h1 className="text-3xl font-bold mb-8 text-gray-900">{book?.title || '未命名课件'}</h1>
          <div className="leading-relaxed text-gray-700 text-lg tracking-wide">
            {renderContent()}
          </div>
        </div>

        {/* Floating Card for Terms */}
        {hoveredTerm && (
          <div
            className="fixed z-50 w-72 bg-white rounded-xl shadow-2xl border border-blue-100 p-5 pointer-events-auto transition-all duration-150"
            style={{
              left: '50%',
              bottom: '10%',
              transform: 'translateX(-50%)',
            }}
            onMouseEnter={() => {
              if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
            }}
            onMouseLeave={handleMouseLeave}
          >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#3A7BFF] bg-blue-50 px-2 py-0.5 rounded-full uppercase tracking-wider">
                  专业术语
                </span>
                <span className="text-[10px] text-gray-400 font-medium">置信度: {(hoveredTerm.confidence * 100).toFixed(0)}%</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">{hoveredTerm.term_text}</h3>
              <p className="text-sm text-gray-600 leading-relaxed mb-4 line-clamp-4">
                {hoveredTerm.explanation}
              </p>
              <button 
                onClick={() => navigate(`/term/${hoveredTerm.id}`)}
                className="w-full bg-[#3A7BFF] hover:bg-[#2F6CE5] text-white py-2 rounded-lg text-sm font-semibold flex items-center justify-center space-x-1.5 transition-all shadow-md shadow-blue-100"
              >
                <span>深入讲解</span>
                <ExternalLink size={14} />
              </button>
          </div>
        )}

        {learningStatus === 'running' && (
          <button
            aria-label="AI问答与批改"
            onClick={openQADrawer}
            className="fixed right-6 bottom-6 z-[1050] w-16 h-16 rounded-full bg-gradient-to-br from-cyan-300 via-sky-500 to-blue-700 border border-white/70 flex items-center justify-center text-white shadow-lg hover:opacity-90 transition-opacity duration-200 ease-out"
          >
            <Bot size={26} />
          </button>
        )}

        <div
          className={`fixed top-0 right-0 z-[1060] h-full w-[380px] max-w-full bg-white border-l border-gray-200 shadow-2xl transition-transform duration-300 ease-out ${
            qaDrawerOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="h-12 px-4 border-b border-gray-100 flex items-center justify-between">
            <div className="text-sm font-semibold text-gray-900">AI 问答与批改</div>
            <button className="p-1.5 rounded hover:bg-gray-100 text-gray-500" onClick={() => setQaDrawerOpen(false)}>
              <X size={16} />
            </button>
          </div>
          <div className="h-[calc(100%-48px)] overflow-y-auto p-4 space-y-4">
            <div className="text-xs text-gray-500 leading-relaxed">当前作用域：本次会话解析的 PDF 内容</div>

            {qaLoading && (
              <div className="text-sm text-gray-500 inline-flex items-center gap-2">
                <Loader2 size={14} className="animate-spin" />
                正在生成题目…
              </div>
            )}

            {!qaLoading && qaQuestions.map((q, idx) => (
              <div key={q.id} className="rounded-xl border border-gray-100 p-3 space-y-2">
                <div className="text-xs text-gray-400">Q{idx + 1} · {q.question_type}</div>
                <div className="text-sm font-medium text-gray-900 whitespace-pre-wrap">{formatAnswerText(q.stem)}</div>
                {(q.question_type === 'single' || q.question_type === 'multiple') && (
                  <div className="space-y-1">
                    {(q.options || []).map((op: string, i: number) => (
                      <label key={i} className="flex items-center gap-2 text-xs text-gray-700">
                        {q.question_type === 'single' ? (
                          <input
                            type="radio"
                            name={`qa_${q.id}`}
                            checked={qaAnswers[q.id]?.text === op}
                            onChange={() => {
                              setQaAnswers((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] || {}), text: op } }));
                              setQaStartedAtByQ((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }));
                            }}
                          />
                        ) : (
                          <input
                            type="checkbox"
                            checked={(qaAnswers[q.id]?.answers || []).includes(op)}
                            onChange={(e) => {
                              const set = new Set(qaAnswers[q.id]?.answers || []);
                              if (e.target.checked) set.add(op);
                              else set.delete(op);
                              setQaAnswers((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] || {}), answers: Array.from(set) } }));
                              setQaStartedAtByQ((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }));
                            }}
                          />
                        )}
                        <span>{op}</span>
                      </label>
                    ))}
                  </div>
                )}
                {!['single', 'multiple'].includes(q.question_type) && (
                  <textarea
                    className="w-full min-h-20 rounded-lg border border-gray-200 px-2 py-1 text-xs"
                    value={qaAnswers[q.id]?.text || ''}
                    onChange={(e) => setQaAnswers((prev) => ({ ...prev, [q.id]: { ...(prev[q.id] || {}), text: e.target.value } }))}
                    onFocus={() => setQaStartedAtByQ((prev) => ({ ...prev, [q.id]: prev[q.id] || Date.now() }))}
                    placeholder="输入答案"
                  />
                )}
              </div>
            ))}

            {qaQuestions.length > 0 && (
              <button
                disabled={qaSubmitting}
                onClick={submitQA}
                className="w-full h-10 rounded-lg bg-[#3A7BFF] text-white text-sm font-semibold hover:opacity-90 transition-opacity duration-200 ease-out disabled:opacity-60"
              >
                {qaSubmitting ? '批改中…' : '提交并批改'}
              </button>
            )}

            {qaResult && (
              <div className="space-y-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 inline-flex items-center gap-2">
                  <MessageSquare size={14} />
                  总分 {qaResult.total}/{qaResult.full}，综合 {qaResult.score100}
                </div>
                <div className="flex gap-2">
                  <a
                    href={`/api/qa/export-report?setId=${encodeURIComponent(qaSetId)}&userId=${encodeURIComponent(getSessionScopedUserId(sessionId))}&format=html`}
                    target="_blank"
                    className="px-3 py-1.5 rounded-lg text-xs bg-[#3B82F6] text-white hover:opacity-90"
                    rel="noreferrer"
                  >
                    导出HTML讲评
                  </a>
                  <a
                    href={`/api/qa/export-report?setId=${encodeURIComponent(qaSetId)}&userId=${encodeURIComponent(getSessionScopedUserId(sessionId))}&format=pdf`}
                    target="_blank"
                    className="px-3 py-1.5 rounded-lg text-xs bg-gray-900 text-white hover:opacity-90"
                    rel="noreferrer"
                  >
                    导出PDF讲评
                  </a>
                </div>
                {(qaResult.results || []).map((r) => {
                  const q = qaQuestions.find((x) => x.id === r.questionId)
                  return (
                    <div key={r.questionId} className="rounded-xl border border-gray-200 p-3 space-y-2 text-xs">
                      <div className="font-semibold text-gray-900">{q?.stem || r.questionId}</div>
                      <div className="text-gray-600">得分：{r.score}/{r.fullScore}</div>
                      {r.correctAnswer && <AnswerDisplay answer={r.correctAnswer} label="标准答案" />}
                      {r.analysis_html && <div dangerouslySetInnerHTML={{ __html: r.analysis_html }} className="text-gray-700 leading-relaxed" />}
                      <button className="text-[#3B82F6] hover:underline" onClick={openExpandLearning}>
                        {expandLoading ? '拓展学习加载中…' : '拓展学习'}
                      </button>
                    </div>
                  )
                })}
                {expandLinks.length > 0 && (
                  <div className="rounded-lg border border-blue-100 bg-blue-50 p-2 space-y-1">
                    <div className="text-xs font-semibold text-blue-700">拓展阅读（Top-3）</div>
                    {expandLinks.map((x, i) => (
                      <a key={i} href={x.url} target="_blank" rel="noreferrer" className="block text-xs text-blue-700 hover:underline truncate">
                        {i + 1}. {x.title}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
