import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Database, Eraser, Loader2, Sparkles, TriangleAlert } from 'lucide-react'
import { motion } from './lib/motionShim'
import { get, postJson } from './api'
import { useAppearance } from './AppearanceContext'

// Starter questions: short on purpose, so they read as suggestions rather than documentation.
const SAMPLES = [
  'خلاصه فروش کل چقدر است؟',
  'چند مشتری فعال داریم؟',
  'فروش این ماه را با ماه قبل مقایسه کن',
]

const DEFAULT_MODELS = [
  { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
]

function Bubble({ role, text }) {
  const { isDark } = useAppearance()
  const isUser = role === 'user'
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`ag-stagger-item flex items-start gap-3 w-full ${isUser ? 'justify-start flex-row-reverse' : 'justify-start'}`}
    >
      {!isUser && (
        <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/25" aria-hidden="true">
          <Sparkles size={16} />
        </span>
      )}
      <div
        className={`px-4 py-3 rounded-2xl text-sm leading-relaxed max-w-[80%] text-right ${
          isUser
            ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-br-sm shadow-sm shadow-emerald-500/20'
            : isDark
            ? 'bg-[var(--sr-bg-surface)] border border-emerald-500/15 text-[#F5F5F7] rounded-bl-sm'
            : 'bg-[#F5F5F7] border border-black/[0.04] text-[#1D1D1F] rounded-bl-sm'
        }`}
      >
        <p className="whitespace-pre-wrap">{text}</p>
      </div>
    </motion.li>
  )
}

export default function ChatPage() {
  const { isDark, isSolid } = useAppearance()
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [models, setModels] = useState(DEFAULT_MODELS)
  const [model, setModel] = useState(DEFAULT_MODELS[0].id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const scroller = useRef(null)
  const input = useRef(null)

  useEffect(() => {
    let cancelled = false
    get('/chat/models')
      .then((res) => {
        if (cancelled) return
        if (Array.isArray(res?.models) && res.models.length > 0) {
          setModels(res.models)
          const def = res.default_model
          if (def && res.models.some((m) => m.id === def)) {
            setModel(def)
          } else {
            setModel(res.models[0].id)
          }
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy])

  const ask = async (text) => {
    const q = text.trim()
    if (!q || busy) return
    setError('')
    setQuestion('')
    setMessages((m) => [...m, { role: 'user', text: q }])
    setBusy(true)
    try {
      const res = await postJson('/chat', { question: q, model })
      setMessages((m) => [...m, {
        role: 'assistant', text: res.answer, usedDb: res.used_db, usedMemory: res.used_memory,
      }])
    } catch (ex) {
      setError(ex?.message || 'پاسخ گرفتن ممکن نشد.')
    } finally {
      setBusy(false)
      input.current?.focus()
    }
  }

  const onSubmit = (e) => {
    e.preventDefault()
    ask(question)
  }

  // Enter sends, Shift+Enter adds a line — the usual chat habit.
  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      ask(question)
    }
  }

  const empty = messages.length === 0 && !busy

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6">
      <div className={`apple-card relative overflow-hidden border rounded-2xl sm:rounded-3xl p-4 sm:p-6 max-w-4xl mx-auto flex flex-col h-[calc(100vh-200px)] min-h-[580px] transition-colors ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-emerald-500/20 text-[#F5F5F7] shadow-[0_8px_30px_rgba(0,0,0,0.5)]'
          : isSolid
          ? 'bg-white border-slate-200 text-[#1D1D1F] shadow-xs'
          : 'bg-white/85 border-black/[0.04] text-[#1D1D1F] shadow-[0_8px_30px_rgb(0,0,0,0.04)]'
      }`}>
        <div aria-hidden="true" className="ag-chat-aura" data-busy={busy ? 'true' : 'false'} />
        {/* Apple Header */}
        <div className={`flex items-center justify-between pb-4 border-b shrink-0 flex-wrap gap-3 ${
          isDark ? 'border-emerald-500/15' : 'border-black/[0.05]'
        }`}>
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-sm shadow-emerald-500/30">
              <Sparkles size={20} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className={`text-base font-bold ${isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>دستیار هوشمند تحلیل فروش</h1>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}>
                  هوش مصنوعی
                </span>
              </div>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>پاسخ‌ها بر پایهٔ داده‌های امن شعب و هسته‌های مجاز حساب شما خوانده می‌شوند.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div
              role="radiogroup"
              aria-label="انتخاب مدل هوش مصنوعی"
              className={`inline-flex items-center p-0.5 rounded-xl border text-xs ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-emerald-500/20' : 'bg-black/[0.04] border-black/[0.05]'
              }`}
            >
              {models.map((m) => {
                const active = model === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={busy}
                    onClick={() => setModel(m.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? isDark
                          ? 'bg-emerald-500/20 text-emerald-300 shadow-xs'
                          : 'bg-white text-[#1D1D1F] shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-[#86868B] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  isDark ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/20' : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#1D1D1F]'
                }`}
                onClick={() => { setMessages([]); setError('') }}
              >
                <Eraser size={14} />
                <span>گفتگوی جدید</span>
              </button>
            )}
          </div>
        </div>

        {/* Chat message scroll area */}
        <div className="flex-1 overflow-y-auto py-5 space-y-4 px-2" ref={scroller} aria-live="polite">
          {empty && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4 py-8">
              <span className={`w-14 h-14 rounded-3xl flex items-center justify-center shadow-inner ${
                isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' : 'bg-emerald-50 text-emerald-600'
              }`}>
                <Sparkles size={28} />
              </span>
              <div>
                <h3 className={`text-base font-bold ${isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>پرسش درباره داده‌های فروش</h3>
                <p className={`text-xs mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                  هر سؤالی دربارهٔ فروش، شعب، کالاها و روندها بپرسید تا با تحلیل داده پاسخ شما ارائه شود.
                </p>
              </div>
              <div className="flex flex-col gap-2 w-full pt-2">
                <span className={`text-xs font-semibold text-right ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نمونه سؤالات پیشنهادی:</span>
                {SAMPLES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className={`text-right px-4 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-300 border-emerald-500/15'
                        : 'bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] border-black/[0.04]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.length > 0 && (
            <ul className="space-y-4">
              {messages.map((m, i) => (
                <Bubble key={i} role={m.role} text={m.text} />
              ))}
            </ul>
          )}

          {busy && (
            <div className="flex items-start gap-3 w-full">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-500/25">
                <Sparkles size={16} />
              </span>
              <div className={`px-4 py-3 rounded-2xl border text-sm flex items-center gap-2 ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15 text-slate-300' : 'bg-[#F5F5F7] border-black/[0.04] text-[#86868B]'
              }`}>
                <Loader2 size={16} className="animate-spin text-emerald-400" />
                <span>در حال تحلیل داده‌های فروش…</span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2 mb-3 shrink-0" role="alert">
            <TriangleAlert size={14} />
            <span>{error}</span>
          </div>
        )}

        {/* Compose area */}
        <div className={`shrink-0 pt-3 border-t ${isDark ? 'border-emerald-500/15' : 'border-black/[0.05]'}`}>
          <form className={`relative border rounded-2xl p-2 flex items-center gap-2 transition-colors ${
            isDark
              ? 'bg-[var(--sr-bg-surface)] border-emerald-500/20 focus-within:ring-2 focus-within:ring-emerald-500/30 focus-within:border-emerald-500/40'
              : 'bg-[#F5F5F7] border-black/[0.06] focus-within:ring-2 focus-within:ring-emerald-500/25 focus-within:border-emerald-500'
          }`} onSubmit={onSubmit}>
            <textarea
              ref={input}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="سؤال خود را بنویسید (مثلاً: فروش شعبه تهران در مهر چقدر بود؟)..."
              rows={1}
              maxLength={2000}
              disabled={busy}
              aria-label="سؤال شما"
              className={`w-full bg-transparent border-none text-sm px-3 py-1.5 focus:outline-none resize-none ${
                isDark ? 'text-[#F5F5F7] placeholder-slate-500' : 'text-[#1D1D1F] placeholder-[#86868B]'
              }`}
            />
            <button
              type="submit"
              disabled={busy || !question.trim()}
              aria-label="ارسال سؤال"
              className="w-9 h-9 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 text-white flex items-center justify-center transition-[background-color,border-color,color,transform,opacity] shrink-0 active:scale-95 shadow-sm shadow-emerald-500/25 cursor-pointer"
            >
              <ArrowUp size={18} />
            </button>
          </form>
          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500 mt-2.5">
            <Database size={12} />
            <span>هر پاسخ از داده‌های زنده داشبورد خوانده می‌شود · Enter ارسال، Shift+Enter خط جدید</span>
          </p>
        </div>
      </div>
    </div>
  )
}
