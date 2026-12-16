import { useEffect, useState } from 'react'
import {
  AlertOctagon,
  Bookmark,
  BookmarkPlus,
  Mail,
  Radar,
  Send,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserX,
} from 'lucide-react'
import { get, postJson, send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa1 } from '../format'
import { dispatchPinTicket } from './QuickTicketModal'

/* ==========================================================================
   1. Live Anomaly Radar Strip (SalesOverview)
   ========================================================================== */
export function AnomalyRadarStrip({ core = 'kg', onNavigate }) {
  const { isDark } = useAppearance()
  const res = useApi('/intelligence/anomalies', { core })
  const items = res.data?.anomalies ?? []

  if (items.length === 0) return null

  return (
    <section
      aria-label="رادار خودکار ناهنجاری‌ها"
      className={`rounded-2xl border p-3.5 sm:px-5 sm:py-4 mb-4 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-rose-500/25 shadow-[0_6px_24px_rgba(0,0,0,0.3)]'
          : 'bg-white border-rose-200/80 shadow-xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <Radar size={16} className="text-rose-400 shrink-0" />
          <h3 className={`text-xs sm:text-sm font-black ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
            رادار خودکار ناهنجاری‌ها
          </h3>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30 tabular-nums">
            {fa(items.length)} مورد
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {items.slice(0, 6).map((a) => (
          <div
            key={a.id}
            className={`rounded-xl border p-3 transition-colors flex flex-col justify-between gap-2 ${
              a.severity === 'high'
                ? isDark
                  ? 'bg-rose-500/[0.08] border-rose-500/30 text-rose-100'
                  : 'bg-rose-50 border-rose-200 text-rose-950'
                : isDark
                ? 'bg-amber-500/[0.07] border-amber-500/25 text-amber-100'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigate?.(a.target_page || 'branch')}
              className="sr-focus-ring text-right cursor-pointer flex items-start gap-2.5 w-full rounded-lg"
            >
              <AlertOctagon
                size={15}
                className={`shrink-0 mt-0.5 ${a.severity === 'high' ? 'text-rose-400' : 'text-amber-400'}`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold leading-relaxed">{a.title}</div>
                <div className="text-[11px] opacity-80 mt-1 tabular-nums">
                  شعبه: {a.branch} · کلیک برای بررسی ←
                </div>
              </div>
            </button>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  dispatchPinTicket({
                    subject: `پیگیری ناهنجاری: ${a.title}`.slice(0, 120),
                    body: `شعبه: ${a.branch}\nشدت: ${a.severity === 'high' ? 'بالا' : 'متوسط'}\nتوضیح: ${a.title}`,
                    contextLabel: `رادار ناهنجاری (${core})`,
                  })
                }}
                className={`sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                  isDark
                    ? 'border-white/15 bg-white/[0.07] hover:bg-white/[0.14] text-slate-100'
                    : 'border-slate-300 bg-white/90 hover:bg-white text-slate-800'
                }`}
              >
                <span>ثبت پیگیری</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ==========================================================================
   2. Customer Churn Risk & Next-Best-Order Card (CustomerPage / Inactive)
   ========================================================================== */
export function ChurnAndNboCard({ core = 'kg', customerCode = null, onOpenCustomer }) {
  const { isDark } = useAppearance()
  const res = useApi(
    '/intelligence/churn-nbo',
    customerCode ? { core, customer_code: customerCode } : { core, limit: 8 },
  )
  const data = res.data
  if (!data) return null

  if (customerCode && data.customer) {
    const c = data.customer
    const recs = data.recommendations ?? []
    const riskMeta =
      c.churn_risk === 'high'
        ? { label: 'ریسک ریزش بالا', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' }
        : c.churn_risk === 'medium'
        ? { label: 'ریسک متوسط (نیازمند پیگیری)', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' }
        : { label: 'چرخه خرید سالم', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' }

    return (
      <section
        aria-label="تحلیل ریسک ریزش و پیشنهاد سبد خرید"
        className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
          isDark
            ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]'
            : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-emerald-400" />
            <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
              پیش‌بینی ریزش و سبد پیشنهادی هوشمند (NBO)
            </h3>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold border ${riskMeta.cls}`}>
            {riskMeta.label}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className={`rounded-xl p-3 ${isDark ? 'bg-white/[0.04]' : 'bg-slate-50'}`}>
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>چرخه معمول خرید</span>
            <div className="text-sm font-black tabular-nums mt-1">هر {fa1(c.avg_cycle_days)} روز</div>
          </div>
          <div className={`rounded-xl p-3 ${isDark ? 'bg-white/[0.04]' : 'bg-slate-50'}`}>
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>وقفه از آخرین سفارش</span>
            <div className="text-sm font-black tabular-nums mt-1 text-amber-400">{fa(c.days_since_last)} روز</div>
          </div>
          <div className={`rounded-xl p-3 ${isDark ? 'bg-white/[0.04]' : 'bg-slate-50'}`}>
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>تعداد روزهای سفارش</span>
            <div className="text-sm font-black tabular-nums mt-1">{fa(c.order_days)} روز</div>
          </div>
        </div>

        {recs.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold flex items-center gap-1.5 text-emerald-400">
              <ShoppingBag size={13} />
              <span>۳ کالای پیشنهادی پرفروش در شعبه که این مشتری هنوز نخریده:</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {recs.map((p) => (
                <div
                  key={p.product_code}
                  className={`rounded-xl border p-3 text-xs ${
                    isDark ? 'bg-emerald-500/[0.05] border-emerald-500/20' : 'bg-emerald-50/60 border-emerald-200'
                  }`}
                >
                  <div className={`font-extrabold truncate ${isDark ? 'text-slate-100' : 'text-slate-900'}`} title={p.product_name}>
                    {p.product_name}
                  </div>
                  <div className={`mt-1 flex justify-between ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    <span>{p.brand || 'برند اصلی'}</span>
                    <span className="tabular-nums text-emerald-400 font-bold">{fa(p.peer_buyers)} خریدار مشابه</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    )
  }

  const atRisk = data.at_risk ?? []
  if (atRisk.length === 0) return null

  return (
    <section
      aria-label="مشتریان پرارزش در آستانه ریزش"
      className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
        isDark ? 'bg-[var(--sr-bg-surface)] border-amber-500/25' : 'bg-white border-amber-200 shadow-xs'
      }`}
    >
      <div className="flex items-center gap-2">
        <UserX size={16} className="text-amber-400" />
        <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
          هشدار هوشمند ریزش بر اساس چرخه خرید مشتری
        </h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {atRisk.map((c) => (
          <button
            key={c.customer_code}
            type="button"
            onClick={() => onOpenCustomer?.(c.customer_code)}
            className={`text-right rounded-xl border p-3 cursor-pointer transition-colors ${
              isDark
                ? 'bg-white/[0.03] hover:bg-white/[0.07] border-white/10'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className={`text-xs font-extrabold truncate ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {c.customer_name}
            </div>
            <div className="text-[11px] text-amber-400 font-bold mt-1 tabular-nums">
              {fa(c.days_since_last)} روز وقفه (چرخه معمول: {fa1(c.avg_cycle_days)} روز)
            </div>
            <div className={`text-[11px] mt-1 flex justify-between ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              <span>{c.branch}</span>
              <span className="tabular-nums font-bold text-emerald-400">{billions1(c.total_rial)} م.ر</span>
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}

/* ==========================================================================
   3. Saved Views & Personal Watchlist Bar (ExecutiveDashboard / OverviewHeader)
   ========================================================================== */
export function SavedViewsBar({
  username = 'user',
  core = 'kg',
  page,
  month,
  dims = {},
  onApplyView,
  inline = false,
}) {
  const { isDark } = useAppearance()
  const storageKey = `sr_saved_views_v1_${username}_${core}`
  const [views, setViews] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      return raw ? JSON.parse(raw) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      setViews(raw ? JSON.parse(raw) : [])
    } catch {
      setViews([])
    }
  }, [storageKey])

  const persist = (next) => {
    setViews(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // ignore storage quota errors
    }
  }

  const saveCurrent = () => {
    const parts = [dims.branch, dims.brand, month].filter(Boolean)
    const label = parts.length ? parts.join(' · ') : `نمای ${page}`
    const item = { id: String(Date.now()), label, page, month: month || '', dims: { ...dims } }
    persist([item, ...views.filter((v) => v.label !== label)].slice(0, 6))
  }

  const removeView = (id) => persist(views.filter((v) => v.id !== id))

  return (
    <div
      className={
        inline
          ? 'flex items-center gap-2 flex-wrap'
          : 'w-full max-w-[1600px] mx-auto px-2 sm:px-6 mb-2 flex items-center gap-2 flex-wrap'
      }
    >
      <button
        type="button"
        onClick={saveCurrent}
        title="ذخیره فیلترها و صفحه فعلی در نماهای من"
        className={`sr-pressable h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap ${
          isDark
            ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-slate-200'
            : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-700 shadow-xs'
        }`}
      >
        <BookmarkPlus size={14} className="text-emerald-400" />
        <span>ذخیره نمای فعلی</span>
      </button>

      {views.map((v) => (
        <span
          key={v.id}
          className={`h-9 inline-flex items-center gap-1.5 pr-3 pl-2 rounded-xl text-xs font-bold border ${
            isDark
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <button
            type="button"
            onClick={() => onApplyView?.(v)}
            className="inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bookmark size={12} />
            <span>{v.label}</span>
          </button>
          <button
            type="button"
            onClick={() => removeView(v.id)}
            aria-label={`حذف نمای ${v.label}`}
            className="opacity-65 hover:opacity-100 cursor-pointer"
          >
            <Trash2 size={12} />
          </button>
        </span>
      ))}
    </div>
  )
}

/* ==========================================================================
   4. Scheduled Executive Digest Admin Card (Admin LoginAlertsTab)
   ========================================================================== */
export function DigestSchedulerCard() {
  const { isDark } = useAppearance()
  const [cfg, setCfg] = useState(null)
  const [recText, setRecText] = useState('')
  const [saving, setSaving] = useState(false)
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState('')
  const [msgIsError, setMsgIsError] = useState(false)

  useEffect(() => {
    get('/admin/digest/config')
      .then((d) => {
        setCfg(d)
        setRecText((d?.recipients ?? []).join(', '))
      })
      .catch(() => {})
  }, [])

  if (!cfg) return null

  const handleSave = async () => {
    setSaving(true)
    setMsg('')
    setMsgIsError(false)
    try {
      const updated = await send('PUT', '/admin/digest/config', {
        ...cfg,
        recipients: recText,
      })
      setCfg(updated)
      setRecText((updated.recipients ?? []).join(', '))
      setMsg('تنظیمات ارسال خودکار خلاصه مدیریتی ذخیره شد.')
    } catch (e) {
      setMsgIsError(true)
      setMsg(`خطا در ذخیره: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const handleSendNow = async () => {
    setSending(true)
    setMsg('')
    setMsgIsError(false)
    try {
      const res = await postJson('/admin/digest/send-now', { core: cfg.core, recipients: recText })
      const sentOk = res?.delivery?.sent !== false
      setMsgIsError(!sentOk)
      setMsg(res?.delivery?.detail || 'خلاصه مدیریتی آماده شد.')
    } catch (e) {
      setMsgIsError(true)
      setMsg(`خطا در ارسال: ${e?.message || e}`)
    } finally {
      setSending(false)
    }
  }

  return (
    <section
      aria-label="ارسال زمان‌بندی‌شده خلاصه مدیریتی"
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
        isDark ? 'bg-[var(--sr-bg-surface)] border-white/10' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mail size={16} className="text-emerald-400" />
          <div>
            <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
              گزارش خلاصه مدیریتی زمان‌بندی‌شده (Executive Digest)
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              ارسال خودکار خلاصه فروش، ۳ شعبه برتر و هشدارهای ناهنجاری از طریق تنظیمات ایمیل سرور
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.enabled)}
            onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })}
            className="accent-emerald-500"
          />
          <span>فعال‌سازی زمان‌بندی</span>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-bold">دوره ارسال</span>
          <select
            value={cfg.frequency}
            onChange={(e) => setCfg({ ...cfg, frequency: e.target.value })}
            className={`w-full rounded-xl border px-3 py-2 ${isDark ? 'bg-black/30 border-white/10 text-slate-100' : 'bg-slate-50 border-slate-200'}`}
          >
            <option value="daily">روزانه (هر صبح)</option>
            <option value="weekly">هفتگی (شنبه‌ها)</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-bold">ساعت ارسال (۰ تا ۲۳)</span>
          <input
            type="number"
            min={0}
            max={23}
            value={cfg.schedule_hour}
            onChange={(e) => setCfg({ ...cfg, schedule_hour: Number(e.target.value) })}
            className={`w-full rounded-xl border px-3 py-2 tabular-nums ${isDark ? 'bg-black/30 border-white/10 text-slate-100' : 'bg-slate-50 border-slate-200'}`}
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold">هسته گزارش</span>
          <select
            value={cfg.core}
            onChange={(e) => setCfg({ ...cfg, core: e.target.value })}
            className={`w-full rounded-xl border px-3 py-2 ${isDark ? 'bg-black/30 border-white/10 text-slate-100' : 'bg-slate-50 border-slate-200'}`}
          >
            <option value="kg">کوپا گستر (مویرگی)</option>
            <option value="ch">فروشگاه‌های زنجیره‌ای</option>
          </select>
        </label>
      </div>

      <label className="block space-y-1 text-xs">
        <span className="font-bold">گیرندگان ایمیل (با ویرگول جدا کنید)</span>
        <input
          type="text"
          dir="ltr"
          value={recText}
          onChange={(e) => setRecText(e.target.value)}
          placeholder="ceo@amadehlaziz.com, sales@amadehlaziz.com"
          className={`w-full rounded-xl border px-3 py-2 text-left ${isDark ? 'bg-black/30 border-white/10 text-slate-100' : 'bg-slate-50 border-slate-200'}`}
        />
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors disabled:opacity-50"
        >
          {saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات Digest'}
        </button>
        <button
          type="button"
          onClick={handleSendNow}
          disabled={sending}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
            isDark ? 'bg-white/[0.05] hover:bg-white/10 border-white/15 text-emerald-300' : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
          }`}
        >
          <Send size={13} />
          <span>{sending ? 'در حال ارسال…' : 'ارسال آزمایشی همین الان'}</span>
        </button>
        {msg && (
          <span
            className={`text-xs font-semibold ${
              msgIsError
                ? isDark ? 'text-rose-400' : 'text-rose-600'
                : isDark ? 'text-emerald-400' : 'text-emerald-700'
            }`}
          >
            {msg}
          </span>
        )}
      </div>
    </section>
  )
}
