import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { postJson, useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa } from './format'
import { AppleCard } from './ui'

export function TicketsPage({ isAdmin }) {
  const { isDark } = useAppearance()
  const [openId, setOpenId] = useState(null)
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [reply, setReply] = useState('')
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  const list = useApi('/tickets', { v: tick })
  const one = useApi(openId ? `/tickets/${openId}` : null, { v: tick })
  const refresh = () => setTick((n) => n + 1)
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 20000)
    return () => clearInterval(t)
  }, [])
  const setStatus = async (action) => {
    setErr('')
    try {
      await postJson(`/tickets/${openId}/status`, { action })
      refresh()
    } catch (ex) { setErr(ex?.message || 'تغییر وضعیت انجام نشد') }
  }
  const send = async (e) => {
    e.preventDefault()
    setErr('')
    try {
      await postJson('/tickets', { subject: subject.trim(), body: body.trim() })
      setSubject(''); setBody(''); refresh()
    } catch (ex) { setErr(ex?.message || 'ثبت تیکت انجام نشد') }
  }
  const sendReply = async (e) => {
    e.preventDefault()
    setErr('')
    try {
      await postJson(`/tickets/${openId}/messages`, { body: reply.trim() })
      setReply(''); refresh()
    } catch (ex) { setErr(ex?.message || 'ارسال پاسخ انجام نشد') }
  }
  const statusLabel = { open: 'باز', answered: 'پاسخ داده شده', closed: 'بسته' }
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      {err && (
        <div className="glass-surface border border-[#FF453A]/30 rounded-2xl text-[#FF453A] px-5 py-3 text-sm flex items-center justify-between">
          <span>{err}</span>
          <button type="button" onClick={() => setErr('')} className="text-xs font-semibold hover:underline cursor-pointer">بستن</button>
        </div>
      )}

      {/* New Ticket Form (User view) */}
      {!isAdmin && (
        <AppleCard
          title="ثبت تیکت جدید"
          subtitle="پیام و درخواست پشتیبانی شما برای مدیر سامانه ارسال می‌شود"
          badge="پشتیبانی"
        >
          <form className="space-y-4" onSubmit={send}>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[var(--text-secondary)]">موضوع تیکت</label>
              <input
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="عنوان مشکل یا پرسش خود را بنویسید..."
                minLength={3}
                maxLength={120}
                required
                className="glass-input w-full rounded-2xl px-4 py-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[var(--text-secondary)]">شرح درخواست یا مشکل</label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="توضیحات کامل درخواست خود را بنویسید..."
                maxLength={4000}
                rows={4}
                required
                className="glass-input w-full rounded-2xl p-4 text-sm resize-y"
              />
            </div>
            <div className="flex justify-start">
              <button
                type="submit"
                className="inline-flex items-center gap-2 bg-[#0A84FF] hover:opacity-90 text-white text-sm font-semibold px-6 py-2.5 rounded-full shadow-[0_4px_14px_rgba(10,132,255,0.3)] active:scale-[0.98] transition-all cursor-pointer"
              >
                <Send size={15} />
                <span>ثبت تیکت</span>
              </button>
            </div>
          </form>
        </AppleCard>
      )}

      {/* Bento Grid: Master-Detail Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start w-full">
        {/* Ticket List */}
        <div className={`${openId ? 'lg:col-span-5' : 'lg:col-span-12'} w-full`}>
          <AppleCard
            title={isAdmin ? 'همه تیکت‌ها' : 'تیکت‌های من'}
            subtitle="فهرست تیکت‌های پشتیبانی"
            badge={list.data ? `${fa(list.data.tickets.length)} تیکت` : 'در حال بارگذاری'}
          >
            {!list.data && !list.error && <p className="text-sm py-6 text-center text-[var(--text-muted)]">در حال بارگذاری…</p>}
            {list.data && list.data.tickets.length === 0 && (
              <p className="text-sm py-8 text-center text-[var(--text-muted)]">تیکتی ثبت نشده است.</p>
            )}
            {list.data && list.data.tickets.length > 0 && (
              <div className="space-y-2.5 max-h-[580px] overflow-y-auto pr-1">
                {list.data.tickets.map((t) => {
                  const active = openId === t.id
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => setOpenId(t.id)}
                      className={`w-full text-right p-4 rounded-2xl border transition-all flex flex-col gap-2 cursor-pointer ${
                        active
                          ? isDark
                            ? 'bg-[#0A84FF]/15 border-[#0A84FF]/35 shadow-xs'
                            : 'bg-[#0A84FF]/10 border-[#0A84FF]/35 shadow-xs'
                          : 'glass-inset hover:border-[#0A84FF]/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm truncate text-[var(--text-primary)]">{t.subject}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                          t.status === 'open'
                            ? isDark ? 'bg-[#0A84FF]/15 text-sky-400 border border-[#0A84FF]/25' : 'bg-[#0A84FF]/10 text-[#0A84FF]'
                            : t.status === 'answered'
                            ? isDark ? 'bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/25' : 'bg-[#16A34A]/10 text-[#16A34A]'
                            : 'glass-pill text-[var(--text-muted)]'
                        }`}>
                          {statusLabel[t.status] ?? t.status}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
                        <span>{isAdmin ? `${t.owner ?? ''} · ` : ''}{t.updated_at?.slice(0, 16).replace('T', ' ')}</span>
                        {active && <span className="text-[#0A84FF] font-semibold text-[11px]">انتخاب‌شده</span>}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </AppleCard>
        </div>

        {/* Selected Ticket Conversation Thread */}
        {openId && one.data && (
          <div className="lg:col-span-7 w-full">
            <AppleCard
              title={`تیکت: ${one.data.subject}`}
              subtitle={isAdmin ? `مالک: ${one.data.owner ?? ''}` : 'گفت‌وگو با پشتیبانی'}
              badge={statusLabel[one.data.status] ?? one.data.status}
              action={
                isAdmin && (
                  <div className="flex items-center gap-2">
                    {one.data.status === 'closed' ? (
                      <button
                        type="button"
                        onClick={() => setStatus('reopen')}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          isDark ? 'bg-[#30D158]/15 text-[#30D158] hover:bg-[#30D158]/25' : 'bg-[#16A34A]/10 text-[#16A34A] hover:bg-[#16A34A]/20'
                        }`}
                      >
                        باز کردن تیکت
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setStatus('close')}
                        className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer bg-[#FF453A]/15 text-[#FF453A] hover:bg-[#FF453A]/25"
                      >
                        بستن تیکت
                      </button>
                    )}
                  </div>
                )
              }
            >
              {isAdmin && (
                <div className="glass-inset mb-4 text-xs px-3.5 py-2 rounded-2xl text-[var(--text-secondary)]">
                  تیکت‌های بسته‌شده پس از ۷ روز از سرور حذف می‌شوند.
                </div>
              )}

              {/* Message thread */}
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1 mb-5">
                {one.data.messages.map((m, i) => (
                  <div
                    key={i}
                    className={`p-4 rounded-2xl border text-right space-y-1.5 ${
                      m.is_admin
                        ? isDark ? 'bg-[#0A84FF]/12 border-[#0A84FF]/25 mr-4' : 'bg-[#0A84FF]/10 border-[#0A84FF]/25 mr-4'
                        : 'glass-inset ml-4'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {m.is_admin ? '🛡️ پشتیبانی' : `👤 ${m.author}`}
                      </span>
                      <span dir="ltr" className="tabular-nums">{m.created_at?.slice(0, 16).replace('T', ' ')}</span>
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">{m.body}</p>
                  </div>
                ))}
              </div>

              {/* Reply box */}
              {one.data.status === 'closed' && !isAdmin ? (
                <div className="glass-inset p-4 rounded-2xl text-center text-xs text-[var(--text-muted)]">
                  این تیکت بسته شده است. برای پیگیری، تیکت جدید ثبت کنید.
                </div>
              ) : (
                <form className={`space-y-3 pt-3 border-t ${isDark ? 'border-white/[0.08]' : 'border-slate-200/60'}`} onSubmit={sendReply}>
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="پاسخ خود را بنویسید..."
                    maxLength={4000}
                    rows={3}
                    required
                    className="glass-input w-full rounded-2xl p-4 text-sm resize-y"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 bg-[#0A84FF] hover:opacity-90 text-white text-xs font-semibold px-5 py-2.5 rounded-full shadow-[0_4px_14px_rgba(10,132,255,0.3)] active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Send size={14} />
                      <span>ارسال پاسخ</span>
                    </button>
                  </div>
                </form>
              )}
            </AppleCard>
          </div>
        )}
      </div>
    </div>
  )
}
