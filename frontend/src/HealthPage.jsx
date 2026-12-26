import { Suspense, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Edit2,
  FileSpreadsheet,
  Layers,
  LayoutGrid,
  Package,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { confirmDialog } from './components/ConfirmDialog'
import { get, postJson, uploadFile, send } from './api'
import { fa } from './format'
import { AppleKpiCard, rial } from './ui'
import { lazyWithRetry } from './lib/lazyWithRetry'
const AgentHealthSection = lazyWithRetry(() => import('./AgentHealthSection').then((m) => ({ default: m.AgentHealthSection })))
import { ChainHealthSection, HealthCoreSwitch } from './ChainHealthSection'

function HealthCard({ title, subtitle, badge, accent = 'emerald', children, className = '' }) {
  const { isDark } = useAppearance()
  const topLine = {
    emerald: 'via-emerald-400/75',
    sky: 'via-sky-400/75',
    amber: 'via-amber-400/75',
  }[accent] || 'via-emerald-400/75'
  const badgeCls = {
    emerald: isDark ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
    sky: isDark ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-sky-50 text-sky-700 border-sky-200',
    amber: isDark ? 'bg-amber-500/15 text-amber-300 border-amber-500/30' : 'bg-amber-50 text-amber-700 border-amber-200',
  }[accent]
  return (
    <section
      className={`relative rounded-2xl sm:rounded-3xl border p-4 sm:p-6 w-full ${
        isDark
          ? 'bg-[#0A0F0D] border-white/[0.08] text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
          : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
      } ${className}`}
    >
      <div className={`absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-transparent ${topLine} to-transparent pointer-events-none`} />
      {(title || subtitle || badge) && (
        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div>
            {title && <h2 className={`text-sm sm:text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>{title}</h2>}
            {subtitle && <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{subtitle}</p>}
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
  { id: 'personnel', label: 'پرسنل' },
  { id: 'business_managers', label: 'مدیران بیزینس' },
  { id: 'customers', label: 'مشتریان' },
  { id: 'products', label: 'کالاها' },
  { id: 'salesunit', label: 'واحد فروش' },
  { id: 'returns', label: 'مرجوعی' },
  { id: 'targets', label: 'تارگت ماهانه' },
  { id: 'targets_chain', label: 'تارگت زنجیره‌ای' },
  { id: 'vip', label: 'مشتریان VIP' },
]

const EXCEL_UPLOAD_SLOTS = [
  {
    kind: 'personnel',
    title: 'پرسنل و ساختار فروش',
    fileHint: 'پرسنل *.xlsx',
    desc: 'مدیر ناحیه، مدیر شعبه، سرپرست و ویزیتورها',
  },
  {
    kind: 'business_managers',
    title: 'مدیران بیزینس',
    fileHint: 'مدیر بیزینس.xlsx',
    desc: 'نگاشت مدیران بیزینس به گروه‌های کالایی تحت مدیریت',
  },
  {
    kind: 'returns',
    title: 'مرجوعی روزانه',
    fileHint: '40614*.xlsx',
    desc: 'گزارش جامع توزیع (ثبت خودکار تغییرات جدید)',
  },
  {
    kind: 'customers',
    title: 'پایگاه مشتریان',
    fileHint: 'اطلاعات کامل مشتریان.xlsx',
    desc: 'به‌روزرسانی کامل اطلاعات مشتریان',
  },
  {
    kind: 'targets',
    title: 'تارگت ماهانه مویرگی',
    fileHint: 'Target.MM.xlsx',
    desc: 'بودجه و هدف فروش ماهانه پخش مویرگی (انتخاب ماه اختیاری)',
  },
  {
    kind: 'targets_chain',
    title: 'تارگت ماهانه زنجیره‌ای',
    fileHint: 'فروردین 1405.xlsx … آذر 1405.xlsx',
    desc: 'بودجه ریالی و تعدادی فروشگاه‌های زنجیره‌ای (شیت «اهداف» — امکان انتخاب چند فایل)',
  },
  {
    kind: 'products',
    title: 'کالاها و ضرایب',
    fileHint: 'Product.xlsx',
    desc: 'دسته‌بندی کالاها و ضرایب کارتن',
  },
]

const HEALTH_TABS = [
  { id: 'all', label: 'نمای جامع', icon: LayoutGrid },
  { id: 'bi', label: 'پایپ‌لاین BI و سوابق', icon: Server },
  { id: 'uploads', label: 'فایل‌های دستی', icon: FileSpreadsheet },
  { id: 'agent', label: 'سرویس ایجنت', icon: Bot },
  { id: 'diag', label: 'عیب‌یابی و لاگ‌ها', icon: Terminal },
]

function UnitQuality({ report, loading }) {
  const title = 'کنترل واحد فروش و ضریب کارتن'
  if (loading || !report?.available || !report.rows) {
    return (
      <HealthCard title={title} accent="sky">
        <p role="status" className="text-sm">{loading ? 'در حال بررسی واحدهای فروش…'
          : !report?.available ? 'اطلاعات کنترل واحد در دسترس نیست' : 'ردیفی برای بررسی وجود ندارد'}</p>
      </HealthCard>
    )
  }
  const mapping = report.unmatched_rows > 0 || report.ambiguous_rows > 0
  const conversion = report.invalid_multiplier_rows > 0 || report.missing_multiplier_rows > 0 || report.mismatched_multiplier_rows > 0
  const badge = mapping && conversion ? 'بررسی کلید و ضریب'
    : mapping ? 'بررسی کلید کالا' : conversion ? 'بررسی ضریب تبدیل' : 'کلیدها و ضرایب منطبق‌اند'
  const checks = [
    ['ردیف بدون تطبیق کلید', report.unmatched_rows],
    ['کلید متمایز بدون تطبیق', report.unmatched_keys],
    ['ردیف با چند تطبیق احتمالی', report.ambiguous_rows],
    ['ردیف بدون ضریب مرجع', report.missing_multiplier_rows],
    ['ردیف با ضریب نامعتبر', report.invalid_multiplier_rows],
    ['ردیف با ضریب متفاوت از مرجع', report.mismatched_multiplier_rows],
  ]
  return (
    <HealthCard title={title} badge={badge} accent={mapping || conversion ? 'amber' : 'emerald'}>
      <p className="text-sm leading-6">{fa(report.rows)} ردیف فروش بررسی شد.</p>
      {(mapping || conversion) && (
        <>
          <dl className="grid gap-x-6 gap-y-3 my-3 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            {checks.map(([label, count]) => (
              <div key={label} className="flex items-center justify-between gap-2">
                <dt>{label}</dt>
                <dd className="font-bold tabular-nums">{fa(count)}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs leading-6">
            {mapping && 'عدم تطبیق کلید به‌تنهایی نشانهٔ خطا در تعداد کارتن نیست. کد کالا و واحد فروش را با فایل کالاها تطبیق دهید. '}
            هر ردیف ممکن است در چند شاخص شمرده شود.
          </p>
        </>
      )}
    </HealthCard>
  )
}

export function HealthPage({ health, meta, quality: effectiveQuality, qualityLoading, onRefreshQuality, biSync, onTriggerBiSync, isAdmin, healthCore = 'kg', healthCores = {}, onHealthCoreChange }) {
  const { isDark } = useAppearance()
  const [activeTab, setActiveTab] = useState('all')
  const [uploadCat, setUploadCat] = useState('all')
  const [diag, setDiag] = useState(null)
  const [diagLoading, setDiagLoading] = useState(false)
  const [diagError, setDiagError] = useState('')
  const [copied, setCopied] = useState(false)
  const [showRawLogs, setShowRawLogs] = useState(false)
  const [restarting, setRestarting] = useState(false)
  const [restartNotice, setRestartNotice] = useState('')
  const [restartError, setRestartError] = useState('')
  const [uploadBusy, setUploadBusy] = useState('')
  const [uploadFeedback, setUploadFeedback] = useState({})
  const [targetMonth, setTargetMonth] = useState('')
  const [chainTargetMonth, setChainTargetMonth] = useState('')
  const [schedule, setSchedule] = useState([])
  const [scheduleSaving, setScheduleSaving] = useState(false)
  const [scheduleFeedback, setScheduleFeedback] = useState(null)
  const [newScheduleHour, setNewScheduleHour] = useState(0)
  const [newScheduleMinute, setNewScheduleMinute] = useState(0)

  const handleExcelUpload = async (kind, filesOrFile, overwrite = false) => {
    const files = Array.isArray(filesOrFile) ? filesOrFile : filesOrFile ? [filesOrFile] : []
    if (!files.length) return
    const selectedMonth = kind === 'targets' ? targetMonth : kind === 'targets_chain' ? chainTargetMonth : ''
    const isTargetKind = kind === 'targets' || kind === 'targets_chain'
    setUploadBusy(kind)
    let okCount = 0
    let skippedCount = 0
    let lastMsg = ''
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i]
        const prefix = files.length > 1 ? `(${i + 1}/${files.length}) ` : ''
        setUploadFeedback((prev) => ({
          ...prev,
          [kind]: { type: 'info', text: `${prefix}در حال بارگزاری و تبدیل «${file.name}» روی سرور...` },
        }))
        const params = { filename: file.name }
        if (isTargetKind && selectedMonth && files.length === 1) params.month = selectedMonth
        if (overwrite) params.overwrite = true
        try {
          const res = await uploadFile(`/admin/uploads/${kind}`, file, params)
          okCount += 1
          lastMsg = res?.message || 'بارگزاری با موفقیت انجام شد.'
        } catch (e) {
          if (isTargetKind && e?.status === 409 && !overwrite) {
            if (await confirmDialog({ title: 'جایگزینی فایل تارگت', message: `${e.message}\nآیا فایل تارگت این ماه جایگزین شود؟`, confirmLabel: 'بله، جایگزین شود', tone: 'warning' })) {
              const res2 = await uploadFile(`/admin/uploads/${kind}`, file, { ...params, overwrite: true })
              okCount += 1
              lastMsg = res2?.message || 'بارگزاری با موفقیت انجام شد.'
              continue
            }
            skippedCount += 1
            continue
          }
          throw e
        }
      }
      if (files.length === 1 && skippedCount === 1) {
        setUploadFeedback((prev) => ({
          ...prev,
          [kind]: { type: 'warn', text: 'جایگزینی فایل تارگت لغو شد.' },
        }))
      } else {
        const summaryMsg =
          files.length > 1
            ? `${okCount} فایل با موفقیت بارگزاری شد${skippedCount ? ` (${skippedCount} فایل رد شد)` : ''}.`
            : lastMsg
        setUploadFeedback((prev) => ({
          ...prev,
          [kind]: { type: 'ok', text: summaryMsg },
        }))
      }
      await refreshHealthAndDiag(false)
    } catch (e) {
      setUploadFeedback((prev) => ({
        ...prev,
        [kind]: { type: 'err', text: e?.message || 'خطا در بارگزاری یا تبدیل فایل اکسل' },
      }))
    } finally {
      setUploadBusy((cur) => (cur === kind ? '' : cur))
    }
  }

  const serviceAlert = effectiveQuality?.service_alert || diag?.restart_alert || null

  const refreshHealthAndDiag = async (alsoDiag = false) => {
    onRefreshQuality?.()
    if (alsoDiag) {
      await loadDiagnostics()
    }
  }

  const handleRestartServices = async (target = 'all') => {
    setRestarting(true)
    setRestartNotice('')
    setRestartError('')
    try {
      const res = await postJson('/admin/diagnostics/restart-services', { target })
      setRestartNotice(res?.message || 'سرویس‌ها با موفقیت ریستارت شدند.')
      const delayMs = target === 'all' ? 2800 : 1200
      setTimeout(() => {
        refreshHealthAndDiag(Boolean(diag))
      }, delayMs)
    } catch (e) {
      setRestartError(e?.message || 'خطا در ریستارت سرویس‌ها')
    } finally {
      setRestarting(false)
    }
  }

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

  // Load BI sync schedule from admin API on mount
  useEffect(() => {
    if (!isAdmin) return
    let cancelled = false
    get('/admin/bi-sync/schedule')
      .then(({ schedule: loaded }) => {
        if (cancelled) return
        setSchedule(Array.isArray(loaded) ? loaded : [])
      })
      .catch(() => {
        if (cancelled) return
        setSchedule([])
      })
    return () => { cancelled = true }
  }, [isAdmin])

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

  const saveSchedule = async () => {
    if (!isAdmin || scheduleSaving) return
    setScheduleSaving(true)
    setScheduleFeedback(null)
    try {
      const res = await send('PUT', '/admin/bi-sync/schedule', {
        schedule: schedule.map((e) => ({ hour: e.hour, minute: e.minute })),
      })
      setSchedule(Array.isArray(res?.schedule) ? res.schedule : [])
      setScheduleFeedback({ type: 'ok', text: 'زمان‌بندی با موفقیت ذخیره شد.' })
    } catch (e) {
      setScheduleFeedback({ type: 'err', text: e?.message || 'خطا در ذخیره زمان‌بندی' })
    } finally {
      setScheduleSaving(false)
    }
  }

  const isReady = health?.status === 'ready'
  const biData = biSync?.data
  const isRunning = biData?.state === 'running' || biData?.state === 'staging'
  const syncFailed = biData?.state === 'failed'
  const lastSyncTime = biData?.last_successful_sync ? new Date(biData.last_successful_sync).toLocaleString('fa-IR') : '—'
  const logs = biData?.recent_logs || []
  const manualUploads = effectiveQuality?.manual_uploads || []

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
      <div className="sr-surface-card relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex items-center justify-between flex-wrap gap-4">
        <div className="absolute top-0 inset-x-6 h-[2px] bg-gradient-to-l from-emerald-500/0 via-emerald-400/85 to-teal-400/60 pointer-events-none" />

        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 ${
              isReady
                ? 'bg-gradient-to-tr from-emerald-600 to-teal-400 shadow-emerald-500/25'
                : 'bg-gradient-to-tr from-amber-500 to-orange-500 shadow-amber-500/25'
            }`}
          >
            <ShieldCheck size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className={`text-base sm:text-xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                وضعیت سلامت و کیفیت داده‌ها
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  isReady
                    ? isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : isDark
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isReady ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                {isReady ? 'سامانه پایدار و آماده' : 'داده در حال بارگذاری یا ناقص'}
              </span>
            </div>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              بررسی پیوستگی، صحت ردیف‌های فروش و مرجوعی، پایپ‌لاین BI و سازگاری ساختار پایگاه داده
            </p>
          </div>
        </div>

        {/* Section Filter Tabs */}
        <div
          data-tour="health-tabs"
          className={`flex items-center gap-1 p-1 rounded-2xl border flex-nowrap lg:flex-wrap overflow-x-auto max-w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${
            isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-100/90 border-slate-200/80'
          }`}
        >
          {HEALTH_TABS.filter((t) => isAdmin || (t.id !== 'uploads' && t.id !== 'diag' && t.id !== 'agent')).map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? 'bg-gradient-to-l from-emerald-600 to-teal-500 text-white shadow-sm shadow-emerald-500/25'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <Icon size={13} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <HealthCoreSwitch cores={healthCores} value={healthCore} onChange={onHealthCoreChange} />
      {healthCore === 'ch' && <ChainHealthSection quality={effectiveQuality} />}

      {/* Service Restart Alert Banner (Admin Only) */}
      {isAdmin && (serviceAlert?.needs_restart || restartNotice || restartError) && (
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
            restartError
              ? isDark
                ? 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                : 'bg-rose-50 border-rose-200 text-rose-800'
              : serviceAlert?.needs_restart
              ? isDark
                ? 'bg-amber-500/12 border-amber-500/30 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
              : isDark
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs leading-relaxed">
            {serviceAlert?.needs_restart || restartError ? (
              <AlertTriangle size={17} className="shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 size={17} className="shrink-0 mt-0.5" />
            )}
            <div className="space-y-0.5">
              <div className="font-bold">
                {restartError || (serviceAlert?.needs_restart ? serviceAlert.message : restartNotice)}
              </div>
              {serviceAlert?.detail && (
                <div className="font-mono text-xs opacity-80" dir="ltr">
                  {serviceAlert.detail}
                </div>
              )}
              {serviceAlert?.needs_restart && restartNotice && (
                <div className="text-xs font-bold text-emerald-400">{restartNotice}</div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleRestartServices('all')}
            disabled={restarting}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer shrink-0 ${
              restarting
                ? 'bg-amber-500/20 text-amber-300 cursor-not-allowed opacity-80'
                : 'bg-gradient-to-l from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white shadow-sm active:scale-95'
            }`}
          >
            <RefreshCw size={14} className={restarting ? 'animate-spin' : ''} />
            <span>{restarting ? 'در حال ریستارت...' : 'ریستارت سرویس‌ها'}</span>
          </button>
        </div>
      )}

      {/* KPI Cards Row (Always visible on All or BI tab) */}
      {showSection('bi') && (
        <div data-tour="health-kpis" className="grid grid-cols-2 lg:grid-cols-4 gap-3 w-full">
          <AppleKpiCard
            label="کل ردیف‌های تحلیلی"
            value={effectiveQuality ? fa(effectiveQuality.rows) : '—'}
            unit="سطر تراکنش معتبر"
            icon={Layers}
            tone="teal"
          />
          <AppleKpiCard
            label="بدون کد مشتری"
            value={effectiveQuality ? fa(effectiveQuality.null_customer_code) : '—'}
            unit="تراکنش‌های بدون شناسه"
            icon={Users}
            tone={effectiveQuality?.null_customer_code > 0 ? 'amber' : 'green'}
          />
          <AppleKpiCard
            label="بدون تاریخ فاکتور"
            value={effectiveQuality ? fa(effectiveQuality.null_invoice_date) : '—'}
            unit="تراکنش‌های بدون زمان"
            icon={Calendar}
            tone={effectiveQuality?.null_invoice_date > 0 ? 'amber' : 'green'}
          />
          <AppleKpiCard
            label="منفی غیرمرجوعی"
            value={effectiveQuality ? fa(effectiveQuality.negative_rows_non_return) : '—'}
            unit="موارد نامتعارف دیتابیس"
            icon={Activity}
            tone={effectiveQuality?.negative_rows_non_return > 0 ? 'red' : 'green'}
          />
        </div>
      )}

      {showSection('bi') && isAdmin && <UnitQuality report={effectiveQuality?.unit_quality} loading={qualityLoading} />}

      {/* Live BI Sync Pipeline Status & Actions */}
      {showSection('bi') && (
        <div
          className="sr-surface-card relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3.5 w-full md:w-auto">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white font-bold shadow-md shrink-0 ${
                isRunning
                  ? 'bg-gradient-to-tr from-amber-500 to-orange-500 shadow-amber-500/25 animate-pulse'
                  : 'bg-gradient-to-tr from-emerald-600 to-teal-500 shadow-emerald-500/25'
              }`}
            >
              <Server size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className={`text-sm sm:text-base font-extrabold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  پایپ‌لاین خودکار همگام‌سازی سرور مرکزی BI
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    isRunning
                      ? isDark
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/25 animate-pulse'
                        : 'bg-amber-50 text-amber-700 border-amber-200 animate-pulse'
                      : syncFailed
                      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/25'
                      : isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {isRunning ? (biData?.message || 'در حال استخراج مستقیم از BI...')
                    : syncFailed ? 'آخرین همگام‌سازی ناموفق بود' : 'متصل و فعال (زمان‌بندی خودکار ۰۰:۳۰ و ساعتی)'}
                </span>
              </div>
              {isRunning && (
                <div className="w-full bg-black/20 rounded-full h-1.5 overflow-hidden mt-2.5">
                  <div
                    className="bg-gradient-to-l from-amber-400 to-emerald-500 h-full rounded-full transition-colors duration-300"
                    style={{ width: `${biData?.progress || 25}%` }}
                  />
                </div>
              )}
              <div className={`flex items-center gap-3 text-xs mt-1.5 flex-wrap ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <span>
                  منبع: <b className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>سرور BI مرکزی</b>
                </span>
                <span>•</span>
                <span>
                  آخرین همگام‌سازی موفق: <b className={isDark ? 'text-slate-200' : 'text-slate-800'}>{lastSyncTime}</b>
                </span>
                {biData?.max_invoice_date && (
                  <>
                    <span>•</span>
                    <span>
                      حداکثر تاریخ فاکتور: <b className={isDark ? 'text-slate-200' : 'text-slate-800'}>{faDate(biData.max_invoice_date)}</b>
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
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                  isRunning
                    ? 'bg-amber-500/20 text-amber-400 cursor-not-allowed opacity-80'
                    : 'bg-gradient-to-l from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-md shadow-emerald-500/20 active:scale-95'
                }`}
              >
                <RefreshCw size={15} className={isRunning ? 'animate-spin' : ''} />
                <span>{isRunning ? (biData?.message || 'در حال همگام‌سازی...') : 'همگام‌سازی فوری از سرور BI'}</span>
              </button>
            ) : (
              <div className={`text-xs px-3 py-1.5 rounded-xl border ${isDark ? 'bg-white/[0.04] border-white/[0.08] text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                همگام‌سازی خودکار (پیش‌فرض ۰۰:۰۰)
              </div>
            )}
          </div>
        </div>
      )}

      {/* BI Sync Schedule Settings */}
      {showSection('bi') && isAdmin && (
        <HealthCard
          title="زمان‌بندی خودکار همگام‌سازی سرور BI"
          subtitle="ساعت و دقیقه وارد شده در هر روز یک‌بار همگام‌سازی اجرا می‌شود (پیش‌فرض فقط ساعت ۰۰:۰۰)"
          badge="تنظیم زمان‌بندی"
          accent="sky"
        >
          <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:justify-between mt-3">
            <div className="flex flex-wrap gap-2 pr-1">
              {schedule.length > 0 ? (
                schedule.map((e) => {
                  const minute = e.minute
                  const hour = e.hour
                  const label = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
                  return (
                    <span
                      key={label}
                      dir="ltr"
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
                        isDark
                          ? 'bg-white/[0.04] border-white/[0.08] text-slate-200'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {label}
                      <button
                        type="button"
                        onClick={() => {
                          setSchedule(schedule.filter((x) => x.hour !== hour || x.minute !== minute))
                          setScheduleFeedback(null)
                        }}
                        className={`p-0.5 rounded-md transition-colors cursor-pointer ${
                          isDark
                            ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/15'
                            : 'text-slate-500 hover:text-rose-600 hover:bg-rose-100'
                        }`}
                        title={`حذف ${label}`}
                        aria-label={`حذف ${label}`}
                      >
                        <X size={13} />
                      </button>
                    </span>
                  )
                })
              ) : (
                <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  بدون زمان‌بندی (تنها همگام‌سازی فوری)
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <div className="flex items-center gap-1.5" dir="ltr">
                <input
                  type="number"
                  min="0"
                  max="23"
                  placeholder="ساعت"
                  aria-label="ساعت"
                  value={newScheduleHour}
                  onChange={(e) => {
                    const n = parseInt(e.target.value || '0', 10)
                    setNewScheduleHour(Number.isNaN(n) ? 0 : Math.min(23, Math.max(0, n)))
                  }}
                  className={`w-14 text-center text-xs font-bold rounded-xl border p-1.5 transition-colors ${
                    isDark
                      ? 'bg-white/[0.04] border-white/[0.12] text-slate-100 placeholder:text-slate-500'
                      : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400'
                  }`}
                />
                <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>:</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  placeholder="دقیقه"
                  aria-label="دقیقه"
                  value={newScheduleMinute}
                  onChange={(e) => {
                    const n = parseInt(e.target.value || '0', 10)
                    setNewScheduleMinute(Number.isNaN(n) ? 0 : Math.min(59, Math.max(0, n)))
                  }}
                  className={`w-14 text-center text-xs font-bold rounded-xl border p-1.5 transition-colors ${
                    isDark
                      ? 'bg-white/[0.04] border-white/[0.12] text-slate-100 placeholder:text-slate-500'
                      : 'bg-white border-slate-300 text-slate-800 placeholder:text-slate-400'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  const h = Math.min(23, Math.max(0, newScheduleHour))
                  const m = Math.min(59, Math.max(0, newScheduleMinute))
                  if (schedule.some((e) => e.hour === h && e.minute === m)) return
                  setSchedule([...schedule, { hour: h, minute: m }].sort((a, b) => a.hour * 60 + a.minute - b.hour * 60 - b.minute))
                  setNewScheduleHour(0)
                  setNewScheduleMinute(0)
                  setScheduleFeedback(null)
                }}
                className="flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer text-white bg-gradient-to-l from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 shadow-sm"
              >
                <Plus size={13} /> افزودن
              </button>
            </div>

            <button
              type="button"
              disabled={scheduleSaving}
              onClick={saveSchedule}
              className={`flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer shrink-0 ${
                scheduleSaving
                  ? 'bg-amber-500/20 text-amber-400 cursor-not-allowed opacity-80'
                  : 'bg-gradient-to-l from-emerald-600 to-teal-500 text-white shadow-sm hover:from-emerald-500 hover:to-teal-400 active:scale-95'
              }`}
            >
              <Save size={13} className={scheduleSaving ? 'animate-spin' : ''} />
              {scheduleSaving ? 'در حال ثبت...' : 'ثبت'}
            </button>
          </div>
          {scheduleFeedback && (
            <div
              className={`mt-2.5 text-xs font-bold ${
                scheduleFeedback.type === 'ok'
                  ? 'text-emerald-500'
                  : 'text-rose-500'
              }`}
            >
              {scheduleFeedback.text}
            </div>
          )}
          <div className={`mt-3 text-xs ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
            هر عدد ساعت و دقیقه را در هر روز یک‌بار اجرا می‌کند. تنظیمات پس از ثبت بلافاصله بدون ریستارت اعمال می‌شود و هر‌گاه برنامه‌ریز به ساعت تنظیم‌شده برسد، همگام‌سازی اجرا می‌گردد.
          </div>
        </HealthCard>
      )}

      {/* Direct Excel Upload to Server */}
      {showSection('uploads') && isAdmin && (
        <div data-tour="health-uploads">
          <HealthCard
            title="بارگزاری مستقیم فایل‌های اکسل روی سرور"
            subtitle="انتخاب مستقیم فایل اکسل (.xlsx) برای تبدیل خودکار و اعمال فوری در پایگاه داده بدون نیاز به اجرای sr.bat"
            badge="تبدیل مستقیم روی سرور"
            accent="sky"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-2">
              {EXCEL_UPLOAD_SLOTS.map((slot) => {
              const busy = uploadBusy === slot.kind
              const disabled = Boolean(uploadBusy)
              const fb = uploadFeedback[slot.kind]
              const matchedItem = manualUploads.find((u) => u.category === slot.kind)
              return (
                <div
                  key={slot.kind}
                  className={`flex flex-col justify-between p-3.5 rounded-2xl border transition-colors ${
                    isDark
                      ? 'bg-white/[0.025] border-white/[0.08] hover:border-sky-500/35'
                      : 'bg-slate-50/90 border-slate-200/90 hover:border-sky-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`text-xs font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {slot.title}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          matchedItem
                            ? matchedItem.status === 'pending'
                              ? isDark ? 'bg-amber-500/15 text-amber-300' : 'bg-amber-50 text-amber-700'
                              : isDark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700'
                            : isDark ? 'bg-white/[0.06] text-slate-400' : 'bg-slate-200/70 text-slate-600'
                        }`}
                      >
                        {matchedItem ? (matchedItem.status === 'pending' ? 'در انتظار' : 'بارگزاری‌شده') : 'ثبت‌نشده'}
                      </span>
                    </div>
                    <div className={`text-[11px] font-mono truncate ${isDark ? 'text-sky-300/80' : 'text-sky-700'}`}>
                      {slot.fileHint}
                    </div>
                    <p className={`text-[11px] mt-1 leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {slot.desc}
                    </p>
                    {(slot.kind === 'targets' || slot.kind === 'targets_chain') && (
                      <select
                        value={slot.kind === 'targets' ? targetMonth : chainTargetMonth}
                        onChange={(e) =>
                          slot.kind === 'targets' ? setTargetMonth(e.target.value) : setChainTargetMonth(e.target.value)
                        }
                        disabled={disabled}
                        className={`mt-2 w-full text-[11px] font-semibold px-2 py-1.5 rounded-xl border sr-focus-ring ${
                          isDark
                            ? 'bg-[var(--sr-bg-canvas)] border-white/[0.1] text-slate-200'
                            : 'bg-white border-slate-200 text-slate-800'
                        }`}
                      >
                        <option value="">تشخیص خودکار ماه از نام فایل</option>
                        {Array.from({ length: 12 }, (_, i) => `1405/${String(i + 1).padStart(2, '0')}`).map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="mt-3 space-y-2">
                    <label
                      className={`flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl text-xs font-extrabold transition-colors ${
                        disabled
                          ? 'opacity-55 cursor-not-allowed bg-slate-500/20 text-slate-400'
                          : 'cursor-pointer bg-sky-600 hover:bg-sky-500 text-white shadow-xs'
                      }`}
                    >
                      {busy ? <RefreshCw size={13} className="animate-spin" /> : <Upload size={13} />}
                      <span>
                        {busy
                          ? 'در حال پردازش...'
                          : slot.kind === 'targets_chain'
                          ? 'انتخاب فایل‌های اکسل زنجیره'
                          : 'انتخاب و بارگزاری اکسل'}
                      </span>
                      <input
                        type="file"
                        accept=".xlsx"
                        multiple={slot.kind === 'targets_chain'}
                        disabled={disabled}
                        className="hidden"
                        onChange={(e) => {
                          const list = Array.from(e.target.files || [])
                          e.target.value = ''
                          if (list.length) handleExcelUpload(slot.kind, slot.kind === 'targets_chain' ? list : list[0])
                        }}
                      />
                    </label>
                    {fb && (
                      <div
                        className={`text-[11px] font-medium px-2.5 py-1.5 rounded-xl border leading-relaxed ${
                          fb.type === 'ok'
                            ? isDark ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : fb.type === 'err'
                            ? isDark ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
                            : fb.type === 'warn'
                            ? isDark ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'
                            : isDark ? 'bg-sky-500/10 border-sky-500/30 text-sky-300' : 'bg-sky-50 border-sky-200 text-sky-800'
                        }`}
                      >
                        {fb.text}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </HealthCard>
        </div>
      )}

      {/* Business Managers Mapping Health */}
      {showSection('uploads') && isAdmin && effectiveQuality?.business_managers_health && (
        <HealthCard
          title="گزارش سلامت نگاشت مدیران بیزینس"
          subtitle="پایش تطابق فایل مدیران بیزینس با گروه‌های کالایی ثبت‌شده در داده‌های فروش"
          badge={effectiveQuality.business_managers_health.loaded ? `${fa(effectiveQuality.business_managers_health.managers_count)} مدیر` : 'بارگزاری‌نشده'}
          accent={effectiveQuality.business_managers_health.unmapped_sales_groups?.length ? 'amber' : 'emerald'}
        >
          {!effectiveQuality.business_managers_health.loaded ? (
            <div className={`text-xs py-4 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              فایل مدیران بیزینس هنوز در پایگاه داده بارگزاری نشده است؛ از بخش «بارگزاری مستقیم» فایل «مدیر بیزینس.xlsx» را بارگزاری کنید.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <AppleKpiCard
                  label="مدیران بیزینس"
                  value={fa(effectiveQuality.business_managers_health.managers_count)}
                  unit="مدیر ثبت‌شده"
                  icon={Briefcase}
                  tone="teal"
                />
                <AppleKpiCard
                  label="گروه‌های کالایی نگاشت‌شده"
                  value={fa(effectiveQuality.business_managers_health.product_groups_count)}
                  unit={`${fa(effectiveQuality.business_managers_health.total_rows)} ردیف`}
                  icon={Package}
                  tone="green"
                />
                <AppleKpiCard
                  label="گروه‌های فروش بدون مدیر"
                  value={fa(effectiveQuality.business_managers_health.unmapped_sales_groups?.length ?? 0)}
                  unit={effectiveQuality.business_managers_health.ad_group_unmapped ? 'به جز گروه تبلیغاتی' : 'در داده‌های فروش'}
                  icon={AlertTriangle}
                  tone={effectiveQuality.business_managers_health.unmapped_sales_groups?.length ? 'amber' : 'green'}
                />
                <AppleKpiCard
                  label="گروه‌های بدون تراکنش فروش"
                  value={fa(effectiveQuality.business_managers_health.mapped_without_sales?.length ?? 0)}
                  unit="در هسته‌های فروش"
                  icon={Activity}
                  tone={effectiveQuality.business_managers_health.mapped_without_sales?.length ? 'amber' : 'teal'}
                />
              </div>
              {(effectiveQuality.business_managers_health.unmapped_sales_groups?.length > 0 || effectiveQuality.business_managers_health.mapped_without_sales?.length > 0) && (
                <div className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                  isDark ? 'bg-amber-500/10 border-amber-500/25 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}>
                  {effectiveQuality.business_managers_health.unmapped_sales_groups?.length > 0 && (
                    <div>
                      <span className="font-bold">گروه‌های فروش بدون مدیر بیزینس: </span>
                      <span>{effectiveQuality.business_managers_health.unmapped_sales_groups.join('، ')}</span>
                    </div>
                  )}
                  {effectiveQuality.business_managers_health.mapped_without_sales?.length > 0 && (
                    <div>
                      <span className="font-bold">گروه‌های تعریف‌شده بدون فروش: </span>
                      <span>{effectiveQuality.business_managers_health.mapped_without_sales.join('، ')}</span>
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {(effectiveQuality.business_managers_health.managers ?? []).map((m) => (
                  <div
                    key={m.name}
                    className={`p-3 rounded-2xl border ${isDark ? 'bg-white/[0.02] border-white/[0.07]' : 'bg-slate-50 border-slate-200/80'}`}
                  >
                    <div className={`text-xs font-extrabold mb-1.5 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{m.name}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.product_groups.map((pg) => (
                        <span
                          key={pg}
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
                            isDark ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {pg}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </HealthCard>
      )}

      {/* Manual Uploaded Files Status */}
      {showSection('uploads') && isAdmin && effectiveQuality && (
        <HealthCard
          title="وضعیت فایل‌های بارگزاری‌شده دستی"
          subtitle="آخرین تاریخ بارگزاری و اعمال فایل‌های مشتریان، کالاها، واحد فروش، مرجوعی، تارگت و مشتریان VIP در پایگاه داده"
          badge={`${fa(manualUploads.length)} فایل`}
        >
          {manualUploads.length === 0 ? (
            <div className={`text-center py-6 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              هیچ فایل دستی در گزارش بارگزاری ثبت نشده است.
            </div>
          ) : (
            <div className="space-y-4 mt-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {latestByCategory.map(({ id, label, item }) => (
                  <div
                    key={id}
                    className={`p-3 rounded-2xl border transition-colors ${
                      isDark ? 'bg-white/[0.025] border-white/[0.07] hover:border-emerald-500/25' : 'bg-slate-50/80 border-slate-200/80 hover:border-emerald-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className={`text-xs font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        <FileSpreadsheet size={13} className="text-emerald-500 shrink-0" />
                        {label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          item.status === 'pending'
                            ? isDark
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-amber-50 text-amber-700'
                            : isDark
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {item.status === 'pending' ? 'در انتظار اعمال' : 'به‌روز'}
                      </span>
                    </div>
                    <div className={`text-xs font-extrabold tabular-nums ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      {faDateTime(item.loaded_at || item.file_mtime)}
                    </div>
                    <div className={`text-xs mt-1 truncate font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`} title={item.file_name}>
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
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      uploadCat === c.id
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : isDark
                        ? 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-2xl border border-white/[0.05]">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b font-bold ${isDark ? 'border-white/[0.06] text-slate-400 bg-white/[0.02]' : 'border-slate-200 text-slate-500 bg-slate-50'}`}>
                      <th className="py-2.5 px-3">نام فایل</th>
                      <th className="py-2.5 px-3">دسته</th>
                      <th className="py-2.5 px-3">وضعیت</th>
                      <th className="py-2.5 px-3">تعداد ردیف</th>
                      <th className="py-2.5 px-3">حجم فایل</th>
                      <th className="py-2.5 px-3">آخرین زمان اعمال در دیتابیس</th>
                      <th className="py-2.5 px-3">تاریخ فایل روی سرور</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-white/[0.04]' : 'divide-slate-100'}`}>
                    {filteredUploads.map((f) => (
                      <tr key={f.file_name} className={`transition-colors font-medium ${isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50/50'}`}>
                        <td className={`py-2.5 px-3 font-mono text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{f.file_name}</td>
                        <td className={`py-2.5 px-3 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{f.label}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                              f.status === 'pending'
                                ? isDark
                                  ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25'
                                  : 'bg-amber-50 text-amber-700'
                                : isDark
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {f.status === 'pending' ? 'در انتظار اعمال' : 'اعمال‌شده'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">{f.row_count != null ? fa(f.row_count) : '—'}</td>
                        <td className={`py-2.5 px-3 tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{formatSize(f.file_size)}</td>
                        <td className={`py-2.5 px-3 tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{faDateTime(f.loaded_at)}</td>
                        <td className={`py-2.5 px-3 tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{faDateTime(f.file_mtime)}</td>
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
          <div className="overflow-x-auto mt-2 rounded-2xl border border-white/[0.05]">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b font-bold ${isDark ? 'border-white/[0.06] text-slate-400 bg-white/[0.02]' : 'border-slate-200 text-slate-500 bg-slate-50'}`}>
                  <th className="py-2.5 px-3">شناسه</th>
                  <th className="py-2.5 px-3">زمان شروع</th>
                  <th className="py-2.5 px-3">وضعیت</th>
                  <th className="py-2.5 px-3">سطرهای فروش</th>
                  <th className="py-2.5 px-3">سطرهای پروموشن</th>
                  <th className="py-2.5 px-3">سطرهای مرجوعی</th>
                  <th className="py-2.5 px-3">تعداد فاکتورها</th>
                  <th className="py-2.5 px-3">مبلغ خالص (ریال)</th>
                  <th className="py-2.5 px-3">مدت زمان</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-white/[0.04]' : 'divide-slate-100'}`}>
                {logs.map((log) => (
                  <tr key={log.id} className={`transition-colors font-medium ${isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50/50'}`}>
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-400">#{log.id}</td>
                    <td className={`py-2.5 px-3 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{log.sync_started_at ? new Date(log.sync_started_at).toLocaleString('fa-IR') : '—'}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          String(log.status).toLowerCase() === 'success'
                            ? isDark
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                              : 'bg-emerald-50 text-emerald-700'
                            : isDark
                            ? 'bg-rose-500/15 text-rose-400 border border-rose-500/25'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {log.status === 'success' ? 'موفق (Atomic Swap)' : 'ناموفق'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{log.total_rows_sales ? fa(log.total_rows_sales) : '—'}</td>
                    <td className="py-2.5 px-3 tabular-nums">{log.total_rows_promo ? fa(log.total_rows_promo) : '—'}</td>
                    <td className="py-2.5 px-3 tabular-nums text-rose-400">{log.total_rows_returns ? fa(log.total_rows_returns) : '—'}</td>
                    <td className={`py-2.5 px-3 font-bold tabular-nums ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{log.total_invoices ? fa(log.total_invoices) : '—'}</td>
                    <td className={`py-2.5 px-3 font-bold tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{log.total_net_rial ? rial(log.total_net_rial) : '—'}</td>
                    <td className="py-2.5 px-3 tabular-nums text-slate-400">{log.duration_seconds != null ? `${fa(log.duration_seconds.toFixed(1))} ثانیه` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </HealthCard>
      )}

      {/* Agent Service Status & Model Configuration (Admin Only) */}
      {showSection('agent') && isAdmin && (
        <div data-tour="health-agent">
          <Suspense fallback={<div className="banner" dir="rtl" role="status">در حال بارگذاری تنظیمات سرویس ایجنت…</div>}>
            <AgentHealthSection />
          </Suspense>
        </div>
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
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.1] text-slate-100 border border-white/10'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                }`}
              >
                <Terminal size={14} className={diagLoading ? 'animate-spin' : ''} />
                <span>{diagLoading ? 'در حال بررسی لاگ‌ها...' : 'بررسی زنده وضعیت و لاگ‌ها'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadDiagnostics('txt')}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-l from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white transition-colors cursor-pointer shadow-xs"
              >
                <Download size={14} />
                <span>دانلود گزارش کامل (.txt)</span>
              </button>
              <button
                type="button"
                onClick={() => downloadDiagnostics('json')}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  isDark
                    ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/25'
                    : 'bg-sky-50 hover:bg-sky-100 text-sky-700 border-sky-200'
                }`}
              >
                <Download size={14} />
                <span>دانلود خروجی (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => handleRestartServices('all')}
                disabled={restarting}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  restarting
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/30 cursor-not-allowed'
                    : isDark
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/25'
                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                }`}
              >
                <RefreshCw size={14} className={restarting ? 'animate-spin' : ''} />
                <span>{restarting ? 'در حال ریستارت...' : 'ریستارت سرویس‌ها (sr-sync / sr-api)'}</span>
              </button>
              <button
                type="button"
                onClick={copyDiagnostics}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  isDark
                    ? 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/10'
                    : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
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
                      className={`mt-2 p-3.5 rounded-2xl border text-xs font-mono overflow-x-auto max-h-72 overflow-y-auto ${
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
