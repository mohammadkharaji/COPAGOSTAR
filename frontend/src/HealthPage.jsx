import { useState } from 'react'
import { motion } from 'motion/react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Layers,
  LayoutGrid,
  Package,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Users,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { get } from './api'
import { billions1, fa } from './format'
import { AppleKpiCard, rial } from './ui'

function HealthCard({ title, subtitle, badge, accent = 'emerald', children, className = '' }) {
  const { isDark } = useAppearance()
  const topLine = {
    emerald: 'via-[#30D158]/70',
    sky: 'via-[#0A84FF]/70',
    amber: 'via-[#FF9F0A]/70',
  }[accent] || 'via-[#0A84FF]/70'
  const badgeCls = {
    emerald: isDark ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/30' : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/25',
    sky: isDark ? 'bg-[#0A84FF]/15 text-sky-300 border-[#0A84FF]/30' : 'bg-[#0A84FF]/10 text-[#0A84FF] border-[#0A84FF]/25',
    amber: 'bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/30',
  }[accent]
  return (
    <section
      className={`glass-surface relative rounded-3xl p-5 sm:p-6 w-full ${className}`}
    >
      <div className={`absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-transparent ${topLine} to-transparent pointer-events-none`} />
      {(title || subtitle || badge) && (
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div>
            {title && <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--text-primary)]">{title}</h2>}
            {subtitle && <p className="text-xs mt-0.5 text-[var(--text-secondary)]">{subtitle}</p>}
          </div>
          {badge && (
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${badgeCls}`}>
              {badge}
            </span>
          )}
        </div>
      )}
      {children}
    </section>
  )
}

const faDate = (k) => (/^\d{8}$/.test(String(k)) ? `${String(k).slice(0, 4)}/${String(k).slice(4, 6)}/${String(k).slice(6)}` : k)
const faDateTime = (iso) => (iso ? new Date(iso).toLocaleString('fa-IR') : '—')
const formatSize = (bytes) => {
  if (bytes == null) return '—'
  if (bytes >= 1024 * 1024) return `${fa((bytes / (1024 * 1024)).toFixed(1))} مگابایت`
  if (bytes >= 1024) return `${fa(Math.round(bytes / 1024))} کیلوبایت`
  return `${fa(bytes)} بایت`
}

const UPLOAD_CATEGORIES = [
  { id: 'all', label: 'همه' },
  { id: 'customers', label: 'مشتریان' },
  { id: 'products', label: 'کالاها' },
  { id: 'salesunit', label: 'واحد فروش' },
  { id: 'returns', label: 'مرجوعی' },
  { id: 'targets', label: 'تارگت ماهانه' },
]

const HEALTH_TABS = [
  { id: 'all', label: 'نمای جامع', icon: LayoutGrid },
  { id: 'bi', label: 'پایپ‌لاین BI و سوابق', icon: Server },
  { id: 'uploads', label: 'فایل‌های دستی', icon: FileSpreadsheet },
  { id: 'diag', label: 'عیب‌یابی و لاگ‌ها', icon: Terminal },
]

export function HealthPage({ health, meta, quality, biSync, onTriggerBiSync, isAdmin }) {
  const { isDark } = useAppearance()
  const [activeTab, setActiveTab] = useState('all')
  const [uploadCat, setUploadCat] = useState('all')
  const [diag, setDiag] = useState(null)
  const [diagLoading, setDiagLoading] = useState(false)
  const [diagError, setDiagError] = useState('')
  const [copied, setCopied] = useState(false)
  const [showRawLogs, setShowRawLogs] = useState(false)

  const loadDiagnostics = async () => {
    setDiagLoading(true)
    setDiagError('')
    try {
      const data = await get('/admin/diagnostics/logs', { lines: 150 })
      setDiag(data)
      return data
    } catch (e) {
      setDiagError(e?.message || 'خطا در دریافت لاگ‌های سیستم')
      return null
    } finally {
      setDiagLoading(false)
    }
  }

  const downloadDiagnostics = (format) => {
    const a = document.createElement('a')
    a.href = `/api/admin/diagnostics/logs/download?format=${format}&lines=250`
    a.download = `sr-diagnostics.${format}`
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const copyDiagnostics = async () => {
    const data = diag || (await loadDiagnostics())
    if (!data?.text_report || !navigator.clipboard?.writeText) return
    await navigator.clipboard.writeText(data.text_report)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const isReady = health?.status === 'ready'
  const biData = biSync?.data
  const isRunning = biData?.state === 'running' || biData?.state === 'staging'
  const lastSyncTime = biData?.last_successful_sync ? new Date(biData.last_successful_sync).toLocaleString('fa-IR') : '—'
  const logs = biData?.recent_logs || []
  const manualUploads = quality?.manual_uploads || []

  const latestByCategory = UPLOAD_CATEGORIES
    .filter((c) => c.id !== 'all')
    .map((c) => {
      const match = manualUploads.find((u) => u.category === c.id)
      return { ...c, item: match || null }
    })
    .filter((c) => c.item !== null)

  const filteredUploads = uploadCat === 'all'
    ? manualUploads
    : manualUploads.filter((u) => u.category === uploadCat)

  const showSection = (id) => activeTab === 'all' || activeTab === id

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-5" dir="rtl">
      {/* Executive Observatory Header Bento */}
      <div className="glass-surface relative overflow-hidden rounded-3xl p-5 sm:p-6 flex items-center justify-between flex-wrap gap-4">
        <div className="absolute top-0 inset-x-6 h-[2px] bg-gradient-to-l from-[#0A84FF]/0 via-[#0A84FF]/85 to-[#30D158]/60 pointer-events-none" />

        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 ${
              isReady
                ? 'bg-gradient-to-tr from-[#0A84FF] to-[#30D158] shadow-[#0A84FF]/25'
                : 'bg-gradient-to-tr from-[#FF9F0A] to-orange-500 shadow-[#FF9F0A]/25'
            }`}
          >
            <ShieldCheck size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-base sm:text-xl font-black tracking-tight text-[var(--text-primary)]">
                وضعیت سلامت و کیفیت داده‌ها
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  isReady
                    ? isDark
                      ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/30'
                      : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/25'
                    : 'bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/30'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isReady ? (isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]') + ' animate-pulse' : 'bg-[#FF9F0A]'}`} />
                {isReady ? 'سامانه پایدار و آماده' : 'داده در حال بارگذاری یا ناقص'}
              </span>
            </div>
            <p className="text-xs mt-1 text-[var(--text-secondary)]">
              بررسی پیوستگی، صحت ردیف‌های فروش و مرجوعی، پایپ‌لاین BI و سازگاری ساختار پایگاه داده
            </p>
          </div>
        </div>

        {/* Section Filter Tabs */}
        <div className="glass-inset flex items-center gap-1 p-1 rounded-full flex-wrap">
          {HEALTH_TABS.filter((t) => isAdmin || (t.id !== 'uploads' && t.id !== 'diag')).map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* KPI Cards Row (Always visible on All or BI tab) */}
      {showSection('bi') && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full">
          <AppleKpiCard
            label="کل ردیف‌های تحلیلی"
            value={quality ? fa(quality.rows) : '—'}
            unit="سطر تراکنش معتبر"
            icon={Layers}
            tone="teal"
          />
          <AppleKpiCard
            label="بدون کد مشتری"
            value={quality ? fa(quality.null_customer_code) : '—'}
            unit="تراکنش‌های بدون شناسه"
            icon={Users}
            tone={quality?.null_customer_code > 0 ? 'amber' : 'green'}
          />
          <AppleKpiCard
            label="بدون تاریخ فاکتور"
            value={quality ? fa(quality.null_invoice_date) : '—'}
            unit="تراکنش‌های بدون زمان"
            icon={Calendar}
            tone={quality?.null_invoice_date > 0 ? 'amber' : 'green'}
          />
          <AppleKpiCard
            label="منفی غیرمرجوعی"
            value={quality ? fa(quality.negative_rows_non_return) : '—'}
            unit="موارد نامتعارف دیتابیس"
            icon={Activity}
            tone={quality?.negative_rows_non_return > 0 ? 'red' : 'green'}
          />
        </div>
      )}

      {/* Live BI Sync Pipeline Status & Actions */}
      {showSection('bi') && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-surface relative overflow-hidden rounded-3xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3.5 w-full md:w-auto">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white font-bold shadow-md shrink-0 ${
                isRunning
                  ? 'bg-gradient-to-tr from-[#FF9F0A] to-orange-500 shadow-[#FF9F0A]/25 animate-pulse'
                  : 'bg-[#0A84FF] shadow-[#0A84FF]/25'
              }`}
            >
              <Server size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">
                  پایپ‌لاین خودکار همگام‌سازی سرور مرکزی BI
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    isRunning
                      ? 'bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/25 animate-pulse'
                      : isDark
                      ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/25'
                      : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/25'
                  }`}
                >
                  {isRunning ? (biData?.message || 'در حال استخراج مستقیم از BI...') : 'متصل و فعال (زمان‌بندی خودکار ۰۰:۳۰ و ساعتی)'}
                </span>
              </div>
              {isRunning && (
                <div className="w-full glass-inset rounded-full h-1.5 overflow-hidden mt-2.5">
                  <div
                    className="bg-gradient-to-l from-[#FF9F0A] to-[#0A84FF] h-full rounded-full transition-all duration-300"
                    style={{ width: `${biData?.progress || 25}%` }}
                  />
                </div>
              )}
              <div className="flex items-center gap-3 text-xs mt-1.5 flex-wrap text-[var(--text-secondary)]">
                <span>
                  منبع: <b className={isDark ? 'text-sky-400' : 'text-[#0A84FF]'}>سرور BI مرکزی</b>
                </span>
                <span>•</span>
                <span>
                  آخرین همگام‌سازی موفق: <b className="text-[var(--text-primary)] tabular-nums">{lastSyncTime}</b>
                </span>
                {biData?.max_invoice_date && (
                  <>
                    <span>•</span>
                    <span>
                      حداکثر تاریخ فاکتور: <b className="text-[var(--text-primary)] tabular-nums">{faDate(biData.max_invoice_date)}</b>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-center shrink-0">
            {isAdmin ? (
              <button
                type="button"
                onClick={onTriggerBiSync}
                disabled={isRunning}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                  isRunning
                    ? 'bg-[#FF9F0A]/20 text-[#FF9F0A] cursor-not-allowed opacity-80'
                    : 'bg-[#0A84FF] hover:opacity-90 text-white shadow-[0_4px_14px_rgba(10,132,255,0.3)] active:scale-95'
                }`}
              >
                <RefreshCw size={15} className={isRunning ? 'animate-spin' : ''} />
                <span>{isRunning ? (biData?.message || 'در حال همگام‌سازی...') : 'همگام‌سازی فوری از سرور BI'}</span>
              </button>
            ) : (
              <div className="glass-pill text-xs px-3 py-1.5 rounded-full text-[var(--text-secondary)]">
                همگام‌سازی خودکار هر شب ۰۰:۳۰
              </div>
            )}
          </div>
        </motion.div>
      )}

      {/* Historical reconciliation, not a verification of the current database. */}
      {showSection('bi') && isAdmin && health?.consolidation && (
        <div className="glass-surface relative overflow-hidden rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold shadow-md shrink-0 ${
                isDark ? 'bg-[#30D158]/20 text-[#30D158]' : 'bg-[#16A34A]/15 text-[#16A34A]'
              }`}>
                <CheckCircle2 size={20} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--text-primary)]">
                    گزارش تاریخی تطبیق فرمول تجمیع BI با اکسل مرجع
                  </h2>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black border ${
                    isDark ? 'bg-[#0A84FF]/15 text-sky-300 border-[#0A84FF]/30' : 'bg-[#0A84FF]/10 text-[#0A84FF] border-[#0A84FF]/25'
                  }`}>
                    مرجع تاریخی؛ نه تأیید زنده
                  </span>
                </div>
                <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                  {health.consolidation.badge_text}
                </p>
              </div>
            </div>
            <span className="glass-pill text-xs font-bold px-3 py-1 rounded-full tabular-nums text-[var(--text-primary)]">
              تاریخ مرجع: {health.consolidation.last_cutoff}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="glass-inset p-3.5 rounded-2xl">
              <div className="text-[11px] font-bold mb-1 text-[var(--text-secondary)]">(+) فروش با مالیات (SRSales)</div>
              <div className="text-sm font-black tabular-nums text-[var(--text-primary)]">{fa(health.consolidation.sales_vat_rial)} ریال</div>
              <div className={`text-[10.5px] mt-1 font-semibold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>{billions1(health.consolidation.sales_vat_rial)}</div>
            </div>
            <div className="glass-inset p-3.5 rounded-2xl">
              <div className="text-[11px] font-bold mb-1 text-[var(--text-secondary)]">(+) پروموشن فعال (SRPromotions)</div>
              <div className="text-sm font-black tabular-nums text-[var(--text-primary)]">{fa(health.consolidation.promo_rial)} ریال</div>
              <div className="text-[10.5px] text-[#FF9F0A] mt-1 font-semibold tabular-nums">{billions1(health.consolidation.promo_rial)}</div>
            </div>
            <div className="glass-inset p-3.5 rounded-2xl">
              <div className="text-[11px] font-bold mb-1 text-[var(--text-secondary)]">(-) مرجوعی با مالیات (SRDatedReturn)</div>
              <div className="text-sm font-black text-[#FF453A] tabular-nums">{fa(health.consolidation.returns_vat_rial)} ریال</div>
              <div className="text-[10.5px] text-[#FF453A] mt-1 font-semibold tabular-nums">{billions1(health.consolidation.returns_vat_rial)}</div>
            </div>
            <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-[#30D158]/10 border-[#30D158]/30' : 'bg-[#16A34A]/10 border-[#16A34A]/25'}`}>
              <div className={`text-[11px] font-bold mb-1 ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>(=) مجموع خالص تجمیعی DuckDB</div>
              <div className={`text-sm font-black tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{fa(health.consolidation.verified_net_rial)} ریال</div>
              <div className={`text-[10.5px] mt-1 font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{fa(health.consolidation.verified_invoices)} فاکتور در گزارش تاریخی</div>
            </div>
          </div>
        </div>
      )}

      {/* Manual Uploaded Files Status */}
      {showSection('uploads') && isAdmin && quality && (
        <HealthCard
          title="وضعیت فایل‌های بارگزاری‌شده دستی"
          subtitle="آخرین تاریخ بارگزاری و اعمال فایل‌های مشتریان، کالاها، واحد فروش، مرجوعی و تارگت در پایگاه داده"
          badge={`${fa(manualUploads.length)} فایل`}
        >
          {manualUploads.length === 0 ? (
            <div className="text-center py-6 text-xs text-[var(--text-muted)]">
              هیچ فایل دستی در گزارش بارگزاری ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-4 mt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {latestByCategory.map(({ id, label, item }) => (
                  <div
                    key={id}
                    className="glass-inset p-3 rounded-2xl transition-all hover:border-[#0A84FF]/30"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-bold flex items-center gap-1.5 text-[var(--text-primary)]">
                        <FileSpreadsheet size={13} className="text-[#0A84FF] shrink-0" />
                        {label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.status === 'pending'
                            ? 'bg-[#FF9F0A]/15 text-[#FF9F0A]'
                            : isDark
                            ? 'bg-[#30D158]/15 text-[#30D158]'
                            : 'bg-[#16A34A]/10 text-[#16A34A]'
                        }`}
                      >
                        {item.status === 'pending' ? 'در انتظار اعمال' : 'به‌روز'}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold tabular-nums text-[var(--text-primary)]">
                      {faDateTime(item.loaded_at || item.file_mtime)}
                    </div>
                    <div className="text-[10px] mt-1 truncate font-mono text-[var(--text-muted)]" title={item.file_name}>
                      {item.file_name}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {UPLOAD_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setUploadCat(c.id)}
                    className={`px-3.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
                      uploadCat === c.id
                        ? 'bg-[#0A84FF] text-white shadow-xs'
                        : 'glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className={`overflow-x-auto max-h-80 overflow-y-auto rounded-2xl border ${isDark ? 'border-white/[0.06]' : 'border-slate-200/60'}`}>
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b font-bold ${isDark ? 'border-white/[0.08] text-slate-400 bg-white/[0.03]' : 'border-slate-200/60 text-slate-500 bg-white/50'}`}>
                      <th className="py-3 px-4">نام فایل</th>
                      <th className="py-3 px-4">دسته</th>
                      <th className="py-3 px-4">وضعیت</th>
                      <th className="py-3 px-4">تعداد ردیف</th>
                      <th className="py-3 px-4">حجم فایل</th>
                      <th className="py-3 px-4">آخرین زمان اعمال در دیتابیس</th>
                      <th className="py-3 px-4">تاریخ فایل روی سرور</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
                    {filteredUploads.map((f) => (
                      <tr key={f.file_name} className={`transition-colors font-medium ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'}`}>
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--text-primary)]">{f.file_name}</td>
                        <td className="py-3 px-4 text-[var(--text-secondary)]">{f.label}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              f.status === 'pending'
                                ? 'bg-[#FF9F0A]/15 text-[#FF9F0A] border border-[#FF9F0A]/25'
                                : isDark
                                ? 'bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/25'
                                : 'bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/25'
                            }`}
                          >
                            {f.status === 'pending' ? 'در انتظار اعمال' : 'اعمال‌شده'}
                          </span>
                        </td>
                        <td className="py-3 px-4 tabular-nums">{f.row_count != null ? fa(f.row_count) : '—'}</td>
                        <td className="py-3 px-4 tabular-nums text-[var(--text-secondary)]">{formatSize(f.file_size)}</td>
                        <td className="py-3 px-4 tabular-nums text-[var(--text-primary)]">{faDateTime(f.loaded_at)}</td>
                        <td className="py-3 px-4 tabular-nums text-[var(--text-secondary)]">{faDateTime(f.file_mtime)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </HealthCard>
      )}

      {/* Recent BI Sync Audit Logs Table */}
      {showSection('bi') && logs.length > 0 && (
        <HealthCard
          title="سوابق اجرای پایپ‌لاین همگام‌سازی مستقیم BI (DuckDB Atomic Swap Logs)"
          subtitle="ردگیری سوابق تراکنش‌ها، تعداد فاکتورها، مدت زمان اجرا و وضعیت جایگزینی بدون وقفه دیتابیس"
          badge={`${fa(logs.length)} عملیات اخیر`}
        >
          <div className={`overflow-x-auto mt-2 rounded-2xl border ${isDark ? 'border-white/[0.06]' : 'border-slate-200/60'}`}>
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b font-bold ${isDark ? 'border-white/[0.08] text-slate-400 bg-white/[0.03]' : 'border-slate-200/60 text-slate-500 bg-white/50'}`}>
                  <th className="py-3 px-4">شناسه</th>
                  <th className="py-3 px-4">زمان شروع</th>
                  <th className="py-3 px-4">وضعیت</th>
                  <th className="py-3 px-4">سطرهای فروش</th>
                  <th className="py-3 px-4">سطرهای پروموشن</th>
                  <th className="py-3 px-4">سطرهای مرجوعی</th>
                  <th className="py-3 px-4">تعداد فاکتورها</th>
                  <th className="py-3 px-4">مبلغ خالص (ریال)</th>
                  <th className="py-3 px-4">مدت زمان</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
                {logs.map((log) => (
                  <tr key={log.id} className={`transition-colors font-medium ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'}`}>
                    <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">#{log.id}</td>
                    <td className="py-3 px-4 tabular-nums text-[var(--text-primary)]">{log.sync_started_at ? new Date(log.sync_started_at).toLocaleString('fa-IR') : '—'}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          String(log.status).toLowerCase() === 'success'
                            ? isDark
                              ? 'bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/25'
                              : 'bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/25'
                            : 'bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/25'
                        }`}
                      >
                        {log.status === 'success' ? 'موفق (Atomic Swap)' : 'ناموفق'}
                      </span>
                    </td>
                    <td className="py-3 px-4 tabular-nums">{log.total_rows_sales ? fa(log.total_rows_sales) : '—'}</td>
                    <td className="py-3 px-4 tabular-nums">{log.total_rows_promo ? fa(log.total_rows_promo) : '—'}</td>
                    <td className="py-3 px-4 tabular-nums text-[#FF453A]">{log.total_rows_returns ? fa(log.total_rows_returns) : '—'}</td>
                    <td className="py-3 px-4 font-bold tabular-nums text-[var(--text-primary)]">{log.total_invoices ? fa(log.total_invoices) : '—'}</td>
                    <td className={`py-3 px-4 font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>{log.total_net_rial ? rial(log.total_net_rial) : '—'}</td>
                    <td className="py-3 px-4 tabular-nums text-[var(--text-muted)]">{log.duration_seconds != null ? `${fa(log.duration_seconds.toFixed(1))} ثانیه` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </HealthCard>
      )}

      {/* Diagnostics & Log Export (Admin Only) */}
      {showSection('diag') && isAdmin && (
        <HealthCard
          title="گزارش‌گیری و خروجی لاگ‌های عیب‌یابی سیستم"
          subtitle="دریافت سریع وضعیت هسته‌های داده، سرویس‌های سرور (sr-api / sr-sync) و خطاهای اخیر برای عیب‌یابی فوری"
          badge={diag ? (diag.issues?.length ? `${fa(diag.issues.length)} هشدار` : 'سالم') : 'آماده خروجی'}
        >
          <div className="space-y-4 mt-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={loadDiagnostics}
                disabled={diagLoading}
                className="glass-pill flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer text-[var(--text-primary)] hover:border-[#0A84FF]/40"
              >
                <Terminal size={14} className={diagLoading ? 'animate-spin' : ''} />
                <span>{diagLoading ? 'در حال بررسی لاگ‌ها...' : 'بررسی زنده وضعیت و لاگ‌ها'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadDiagnostics('txt')}
                className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold bg-[#0A84FF] hover:opacity-90 text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)] transition-all cursor-pointer"
              >
                <Download size={14} />
                <span>دانلود گزارش کامل (.txt)</span>
              </button>
              <button
                type="button"
                onClick={() => downloadDiagnostics('json')}
                className="flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer border bg-[#0A84FF]/15 text-[#0A84FF] border-[#0A84FF]/25 hover:bg-[#0A84FF]/25"
              >
                <Download size={14} />
                <span>دانلود خروجی (.json)</span>
              </button>
              <button
                type="button"
                onClick={copyDiagnostics}
                className="glass-pill flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {copied ? <Check size={14} className="text-[#30D158]" /> : <Copy size={14} />}
                <span>{copied ? 'کپی شد' : 'کپی گزارش متنی'}</span>
              </button>
            </div>

            {diagError && (
              <div className={`p-3 rounded-xl border text-xs ${isDark ? 'bg-rose-500/10 border-rose-500/25 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
                {diagError}
              </div>
            )}

            {diag && (
              <div className="space-y-3">
                {diag.issues?.length > 0 ? (
                  <div className="space-y-1.5">
                    {diag.issues.map((issue, i) => (
                      <div
                        key={i}
                        className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                          isDark ? 'bg-amber-500/10 border-amber-500/25 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
                        }`}
                      >
                        <AlertTriangle size={14} className="shrink-0" />
                        <span>{issue}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`p-2.5 rounded-xl border text-xs flex items-center gap-2 ${
                      isDark ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <CheckCircle2 size={14} className="shrink-0" />
                    <span>هیچ خطا یا نقصی در هسته‌های داده و سرویس‌ها مشاهده نشد.</span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className={`p-3.5 rounded-2xl border text-xs space-y-2 ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50 border-slate-200'}`}>
                    <div className={`font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                      <Database size={13} className="text-emerald-500" />
                      <span>وضعیت هسته‌های فروش (fact_sales)</span>
                    </div>
                    {(diag.db_summary?.fact_sales_by_core || []).map((c) => (
                      <div key={c.core} className="flex items-center justify-between tabular-nums">
                        <span className={isDark ? 'text-slate-200' : 'text-slate-800'}>{c.core}</span>
                        <span className="text-emerald-500 font-bold">{fa(c.rows)} ردیف ({faDate(c.min_date)} تا {faDate(c.max_date)})</span>
                      </div>
                    ))}
                  </div>
                  <div className={`p-3.5 rounded-2xl border text-xs space-y-2 ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50 border-slate-200'}`}>
                    <div className={`font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                      <Server size={13} className="text-sky-400" />
                      <span>وضعیت سرویس‌های سیستم</span>
                    </div>
                    {Object.entries(diag.services || {}).map(([name, svc]) => (
                      <div key={name} className="flex items-center justify-between">
                        <span className="font-mono">{name}</span>
                        <span className={`font-bold ${svc.state === 'active' ? 'text-emerald-500' : 'text-amber-500'}`}>
                          {svc.state} ({fa(svc.error_lines?.length || 0)} خطای اخیر)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowRawLogs((v) => !v)}
                    className={`text-xs font-bold underline cursor-pointer ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    {showRawLogs ? 'بستن پیش‌نمایش متن گزارش' : 'نمایش پیش‌نمایش متن گزارش و لاگ‌ها'}
                  </button>
                  {showRawLogs && (
                    <pre
                      dir="ltr"
                      className={`mt-2 p-3.5 rounded-2xl border text-[11px] font-mono overflow-x-auto max-h-72 overflow-y-auto ${
                        isDark ? 'bg-black/60 border-white/10 text-emerald-300/90' : 'bg-slate-900 border-slate-700 text-slate-100'
                      }`}
                    >
                      {diag.text_report}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </div>
        </HealthCard>
      )}

      {/* Limitations & Future Roadmap Row */}
      {showSection('diag') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
          <HealthCard
            title="محدودیت‌های شناخته‌شده داده"
            subtitle="قوانین سیستمی و اعتبارسنجی منابع ورودی"
            badge={`${meta?.limitations?.length ?? 0} مورد`}
          >
            {!(meta?.limitations?.length) ? (
              <div className={`text-center py-8 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>محدودیت خاصی ثبت نشده است.</div>
            ) : (
              <div className="space-y-2.5 mt-2">
                {(meta?.limitations ?? []).map((l) => (
                  <div
                    key={l.code}
                    className={`p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                      l.severity === 'err' || l.severity === 'blocked'
                        ? isDark
                          ? 'bg-rose-500/10 border-rose-500/20 text-rose-300'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                        : l.severity === 'warning'
                        ? isDark
                          ? 'bg-amber-500/10 border-amber-500/20 text-amber-300'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                        : isDark
                        ? 'bg-white/[0.03] border-white/[0.06] text-slate-300'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <span>{l.label}</span>
                  </div>
                ))}
              </div>
            )}
          </HealthCard>

          <HealthCard
            title="گزارش‌های توسعهٔ آینده"
            subtitle="ماژول‌های وابسته به متغیرهای جدید کسب‌وکار"
            badge="نقشه راه"
          >
            <div className="space-y-2.5 mt-2">
              <div
                className={`p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                  isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <Package size={16} className="shrink-0 mt-0.5 text-emerald-400" />
                <div>
                  <b>واحد تعدادی:</b> فعال شد — تحلیل تعداد کالا و روند ماهانه بر مبنای «قلم کالا» (واحد اصلی فروش) گزارش می‌شود، بدون ضریب کارتن.
                </div>
              </div>
              <div
                className={`p-3.5 rounded-2xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                  isDark ? 'bg-sky-500/10 border-sky-500/20 text-sky-300' : 'bg-sky-50 border-sky-200 text-sky-800'
                }`}
              >
                <BarChart3 size={16} className="shrink-0 mt-0.5 text-sky-400" />
                <div>
                  <b>شاخص‌های ریزش و ارزش دوره عمر (CLV):</b> فعال شد — نرخ ریزش، ماتریس کوهورت و ماندگاری و ارزش خرید مشتری در صفحهٔ «متریک مشتری» محاسبه و نمایش داده می‌شود.
                </div>
              </div>
            </div>
          </HealthCard>
        </div>
      )}
    </div>
  )
}
