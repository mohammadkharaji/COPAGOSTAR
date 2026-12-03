import { useEffect, useRef, useState } from 'react'
import { ArrowUp, Database, Eraser, Loader2, Sparkles, TriangleAlert } from 'lucide-react'
import { motion } from 'motion/react'
import { postJson } from './api'
import { useAppearance } from './AppearanceContext'

// Starter questions: short on purpose, so they read as suggestions rather than documentation.
const SAMPLES = [
  'خلاصه فروش کل چقدر است؟',
  'چند مشتری فعال داریم؟',
  'فروش این ماه را با ماه قبل مقایسه کن',
]

function Bubble({ role, text }) {
  const { isDark } = useAppearance()
  const isUser = role === 'user'
  return (
    <motion.li
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`flex items-start gap-3 w-full ${isUser ? 'justify-start flex-row-reverse' : 'justify-start'}`}
    >
      {!isUser && (
        <span className="w-8 h-8 rounded-2xl bg-[#0A84FF] text-white flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(10,132,255,0.3)]" aria-hidden="true">
          <Sparkles size={16} />
        </span>
      )}
      <div
        className={`px-4 py-3 rounded-2xl text-sm leading-relaxed max-w-[80%] text-right ${
          isUser
            ? 'bg-[#0A84FF] text-white rounded-br-sm shadow-[0_4px_14px_rgba(10,132,255,0.3)]'
            : 'glass-inset text-[var(--text-primary)] rounded-bl-sm'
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const scroller = useRef(null)
  const input = useRef(null)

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
      const res = await postJson('/chat', { question: q })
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
      <div className="glass-surface rounded-3xl p-5 sm:p-6 max-w-4xl mx-auto flex flex-col h-[calc(100vh-200px)] min-h-[580px] transition-all">
        {/* Apple Glass Header */}
        <div className={`flex items-center justify-between pb-4 border-b shrink-0 flex-wrap gap-3 ${
          isDark ? 'border-white/[0.08]' : 'border-slate-200/60'
        }`}>
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-[#0A84FF] text-white flex items-center justify-center shadow-[0_4px_14px_rgba(10,132,255,0.3)]">
              <Sparkles size={20} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-[var(--text-primary)]">دستیار هوشمند تحلیل فروش</h1>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  isDark ? 'bg-[#0A84FF]/15 text-sky-300 border-[#0A84FF]/30' : 'bg-[#0A84FF]/10 text-[#0A84FF] border-[#0A84FF]/25'
                }`}>
                  هوش مصنوعی
                </span>
              </div>
              <p className="text-xs mt-0.5 text-[var(--text-secondary)]">پاسخ‌ها بر پایهٔ داده‌های امن شعب و هسته‌های مجاز حساب شما خوانده می‌شوند.</p>
            </div>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              className="glass-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:text-[#0A84FF] transition-colors cursor-pointer"
              onClick={() => { setMessages([]); setError('') }}
            >
              <Eraser size={14} />
              <span>گفتگوی جدید</span>
            </button>
          )}
        </div>

        {/* Chat message scroll area */}
        <div className="flex-1 overflow-y-auto py-5 space-y-4 px-2" ref={scroller} aria-live="polite">
          {empty && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-4 py-8">
              <span className="glass-inset w-14 h-14 rounded-3xl flex items-center justify-center text-[#0A84FF]">
                <Sparkles size={28} />
              </span>
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">پرسش درباره داده‌های فروش</h3>
                <p className="text-xs mt-1 leading-relaxed text-[var(--text-secondary)]">
                  هر سؤالی دربارهٔ فروش، شعب، کالاها و روندها بپرسید تا با تحلیل داده پاسخ شما ارائه شود.
                </p>
              </div>
              <div className="flex flex-col gap-2 w-full pt-2">
                <span className="text-[11px] font-semibold text-right text-[var(--text-secondary)]">نمونه سؤالات پیشنهادی:</span>
                {SAMPLES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => ask(s)}
                    className="glass-inset hover:border-[#0A84FF]/40 text-right px-4 py-2.5 rounded-2xl text-xs font-medium text-[var(--text-primary)] transition-all cursor-pointer"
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
              <span className="w-8 h-8 rounded-2xl bg-[#0A84FF] text-white flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(10,132,255,0.3)]">
                <Sparkles size={16} />
              </span>
              <div className="glass-inset px-4 py-3 rounded-2xl text-sm text-[var(--text-secondary)] flex items-center gap-2">
                <Loader2 size={16} className="animate-spin text-[#0A84FF]" />
                <span>در حال تحلیل داده‌های فروش…</span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="px-4 py-2.5 rounded-2xl bg-[#FF453A]/10 border border-[#FF453A]/30 text-[#FF453A] text-xs flex items-center gap-2 mb-3 shrink-0" role="alert">
            <TriangleAlert size={14} />
            <span>{error}</span>
          </div>
        )}

        {/* Compose area */}
        <div className={`shrink-0 pt-3 border-t ${isDark ? 'border-white/[0.08]' : 'border-slate-200/60'}`}>
          <form className="glass-input relative rounded-2xl p-2 flex items-center gap-2 transition-all focus-within:ring-2 focus-within:ring-[#0A84FF]/25 focus-within:border-[#0A84FF]" onSubmit={onSubmit}>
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
              className="w-full bg-transparent border-none text-sm px-3 py-1.5 focus:outline-none resize-none text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <button
              type="submit"
              disabled={busy || !question.trim()}
              aria-label="ارسال سؤال"
              className="w-9 h-9 rounded-xl bg-[#0A84FF] hover:opacity-90 disabled:opacity-40 text-white flex items-center justify-center transition-all shrink-0 active:scale-95 shadow-[0_4px_12px_rgba(10,132,255,0.3)] cursor-pointer"
            >
              <ArrowUp size={18} />
            </button>
          </form>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)] mt-2.5">
            <Database size={12} />
            <span>هر پاسخ از داده‌های زنده داشبورد خوانده می‌شود · Enter ارسال، Shift+Enter خط جدید</span>
          </p>
        </div>
      </div>
    </div>
  )
}
