import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  Crown,
  Eye,
  Mail,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import { get, postJson, send } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import SearchableEmailSelect from './SearchableEmailSelect'

const TIER_META = {
  branch_manager: {
    tabLabel: 'مدیران شعب',
    tabHint: 'شعبه، سرپرستان و ویزیتورها',
    title: 'گزارش صبحگاهی مدیران شعب',
    subtitle: 'ارسال ایمیل نموداری اختصاصی هر شعبه شامل شاخص‌های کلیدی، روند فروش، عملکرد سرپرستان و ویزیتورهای زیرمجموعه',
    targetLabel: 'شعبه',
    targetPlural: 'شعب',
    autoLabel: 'دریافت خودکار گیرندگان از کاربران سیستم بر اساس نقش و شعبه تخصیص‌یافته',
    notePlaceholder: 'مثلاً: جلسه بررسی عملکرد شعب ساعت ۱۰ صبح برگزار می‌شود',
    icon: Building2,
  },
  supervisor: {
    tabLabel: 'سرپرستان شعب',
    tabHint: 'تیم سرپرستی و ویزیتورها',
    title: 'گزارش صبحگاهی سرپرستان شعب',
    subtitle: 'ارسال ایمیل نموداری اختصاصی هر تیم سرپرستی شامل عملکرد تک‌تک ویزیتورهای زیرمجموعه، برندها و مشتریان در معرض ریزش',
    targetLabel: 'سرپرست',
    targetPlural: 'سرپرستان',
    autoLabel: 'دریافت خودکار گیرندگان از کاربران سیستم بر اساس نقش و تیم سرپرستی تخصیص‌یافته',
    notePlaceholder: 'مثلاً: پیگیری ویزیتورهای با پوشش کمتر از میانگین در اولویت امروز است',
    icon: Users,
  },
  vip: {
    tabLabel: 'واحد VIP',
    tabHint: 'مدیر، دستیار و سرپرست VIP',
    title: 'گزارش صبحگاهی واحد VIP',
    subtitle: 'ارسال ایمیل نموداری اختصاصی واحد مشتریان VIP برای مدیر VIP، دستیار VIP (در سطح مدیر) و سرپرستان ترید VIP',
    targetLabel: 'محدوده VIP / سرپرست ترید',
    targetPlural: 'محدوده‌های VIP',
    autoLabel: 'دریافت خودکار گیرندگان از کاربران واحد VIP (مدیر VIP، دستیار VIP در سطح مدیر و سرپرست VIP)',
    notePlaceholder: 'مثلاً: پیگیری مشتریان VIP بدون خرید ماه جاری در اولویت تیم است',
    icon: Crown,
  },
  business_manager: {
    tabLabel: 'مدیران بیزینس',
    tabHint: 'مدیر و دستیار بیزینس',
    title: 'گزارش صبحگاهی مدیران و دستیاران بیزینس',
    subtitle: 'ارسال ایمیل نموداری اختصاصی گروه‌های کالایی تحت مدیریت برای مدیر بیزینس و دستیار بیزینس (در سطح مدیر)',
    targetLabel: 'مدیر بیزینس',
    targetPlural: 'مدیران بیزینس',
    autoLabel: 'دریافت خودکار گیرندگان از کاربران مدیر بیزینس و دستیار بیزینس (در سطح مدیر)',
    notePlaceholder: 'مثلاً: بررسی سهم گروه‌های کالایی و میانگین سطر فاکتور در جلسه هفتگی',
    icon: Briefcase,
  },
}

const FALLBACK_FIELDS = {
  branch_manager: [
    { id: 'kpi_summary', label: 'کارت‌های شاخص کلیدی شعبه (KPI)', description: 'فروش ناخالص ریالی، کارتن، مشتریان فعال و میانگین فاکتور شعبه', default: true },
    { id: 'monthly_comparison', label: 'مقایسه ماه جاری با ماه قبل', description: 'نمودار مقایسه‌ای فروش ماه جاری شعبه در برابر ماه قبل و درصد رشد', default: true },
    { id: 'daily_trend', label: 'نمودار ستونی روند فروش ۷ روز اخیر', description: 'نمودار ستونی فروش روزانه شعبه به تفکیک تاریخ شمسی', default: true },
    { id: 'supervisors_performance', label: 'نمودار عملکرد سرپرستان زیرمجموعه', description: 'مقایسه فروش و سهم سرپرستان فعال در شعبه', default: true },
    { id: 'visitors_performance', label: 'عملکرد ویزیتورهای زیرمجموعه', description: 'ویزیتورهای برتر و کم‌تحرک شعبه با مبلغ و کارتن', default: true },
    { id: 'top_brands', label: 'نمودار میله‌ای برندهای برتر شعبه', description: 'پرفروش‌ترین برندها و سهم درصدی در شعبه', default: true },
    { id: 'returns_summary', label: 'خلاصه و نرخ مرجوعی شعبه', description: 'مبلغ کل مرجوعی و نسبت آن به فروش ناخالص شعبه', default: true },
    { id: 'anomalies', label: 'هشدارهای ناهنجاری شعبه', description: 'افت فروش روزانه یا جهش نرخ مرجوعی در شعبه', default: true },
  ],
  supervisor: [
    { id: 'kpi_summary', label: 'کارت‌های شاخص کلیدی تیم (KPI)', description: 'فروش ناخالص ریالی، کارتن، مشتریان فعال و تعداد فاکتور تیم', default: true },
    { id: 'monthly_comparison', label: 'مقایسه ماه جاری با ماه قبل', description: 'نمودار مقایسه‌ای فروش ماه جاری تیم در برابر ماه قبل و درصد رشد', default: true },
    { id: 'daily_trend', label: 'نمودار ستونی روند فروش ۷ روز اخیر', description: 'نمودار ستونی فروش روزانه تیم سرپرستی به تفکیک تاریخ شمسی', default: true },
    { id: 'visitors_performance', label: 'جدول و نمودار عملکرد ویزیتورها', description: 'فروش، کارتن، مشتریان فعال، فاکتور و میانگین روزانه هر ویزیتور', default: true },
    { id: 'top_brands', label: 'نمودار میله‌ای برندهای برتر تیم', description: 'پرفروش‌ترین برندها و سهم هر برند در تیم سرپرستی', default: true },
    { id: 'returns_summary', label: 'خلاصه و نرخ مرجوعی تیم', description: 'مبلغ کل مرجوعی تیم و درصد آن نسبت به فروش ناخالص', default: true },
    { id: 'at_risk_customers', label: 'مشتریان در معرض ریزش تیم', description: 'مشتریان باارزشی که از چرخه خرید معمول عقب افتاده‌اند', default: true },
  ],
  vip: [
    { id: 'kpi_summary', label: 'کارت‌های شاخص کلیدی واحد VIP (KPI)', description: 'فروش ناخالص و خالص VIP، کارتن، پوشش مشتریان VIP و تعداد فاکتور', default: true },
    { id: 'monthly_comparison', label: 'مقایسه ماه جاری با ماه قبل واحد VIP', description: 'نمودار مقایسه‌ای فروش ماه جاری مشتریان VIP در برابر ماه قبل', default: true },
    { id: 'daily_trend', label: 'نمودار ستونی روند فروش ۷ روز اخیر VIP', description: 'نمودار ستونی فروش روزانه واحد VIP به تفکیک تاریخ شمسی', default: true },
    { id: 'trade_supervisors_performance', label: 'نمودار میله‌ای عملکرد سرپرستان ترید VIP', description: 'رتبه‌بندی سرپرستان ترید با مبلغ فروش و سهم درصدی', default: true },
    { id: 'vip_branches', label: 'نمودار میله‌ای عملکرد شعب در فروش VIP', description: 'شعب برتر در فروش به مشتریان VIP و VIP+', default: true },
    { id: 'top_vip_customers', label: 'جدول مشتریان VIP برتر', description: 'پرفروش‌ترین مشتریان VIP همراه با سطح، شعبه و مبلغ فروش', default: true },
    { id: 'top_brands', label: 'نمودار میله‌ای برندهای برتر در سبد VIP', description: 'پرفروش‌ترین برندها بین مشتریان VIP', default: true },
    { id: 'returns_summary', label: 'خلاصه و نرخ مرجوعی واحد VIP', description: 'مبلغ کل مرجوعی مشتریان VIP و نسبت آن به فروش ناخالص', default: true },
    { id: 'at_risk_vip', label: 'مشتریان VIP راکد / نیازمند پیگیری', description: 'مشتریان VIP دارای سابقه خرید بدون فاکتور در ماه جاری', default: true },
  ],
  business_manager: [
    { id: 'kpi_summary', label: 'کارت‌های شاخص کلیدی گروه‌های تحت مدیریت (KPI)', description: 'فروش ریالی، کارتن، سهم از کل سبد، میانگین سطر فاکتور و میانگین فاکتور روزانه ویزیتور', default: true },
    { id: 'monthly_comparison', label: 'مقایسه ماه جاری با ماه قبل گروه‌های تحت مدیریت', description: 'مقایسه فروش ماه جاری گروه‌های کالایی تحت مدیریت در برابر ماه قبل', default: true },
    { id: 'daily_trend', label: 'نمودار ستونی روند فروش ۷ روز اخیر', description: 'روند فروش روزانه گروه‌های کالایی تحت مدیریت به تفکیک تاریخ شمسی', default: true },
    { id: 'product_groups_performance', label: 'نمودار میله‌ای عملکرد گروه‌های کالایی تحت مدیریت', description: 'فروش، کارتن و سهم هر گروه کالایی در سبد تحت مدیریت', default: true },
    { id: 'top_branches', label: 'نمودار میله‌ای شعب برتر در گروه‌های تحت مدیریت', description: 'رتبه‌بندی شعب پرفروش برای گروه‌های کالایی مدیر بیزینس', default: true },
    { id: 'top_brands', label: 'نمودار میله‌ای برندهای برتر', description: 'پرفروش‌ترین برندها در گروه‌های کالایی تحت مدیریت', default: true },
    { id: 'top_products', label: 'نمودار میله‌ای کالاهای پرفروش', description: 'پرفروش‌ترین کالاها در گروه‌های کالایی تحت مدیریت', default: true },
    { id: 'returns_summary', label: 'خلاصه و نرخ مرجوعی گروه‌های تحت مدیریت', description: 'مبلغ کل مرجوعی و نسبت آن به فروش ناخالص گروه‌های تحت مدیریت', default: true },
  ],
}

function formatSentTime(iso) {
  if (!iso) return ''
  try {
    const dt = new Date(iso)
    if (Number.isNaN(dt.getTime())) return String(iso)
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(dt)
  } catch {
    return String(iso)
  }
}

export function TierDigestPanel({
  tier,
  initialConfig,
  onConfigUpdated,
  onRefreshTiers,
  systemUsers = [],
  systemRoles = [],
}) {
  const { isDark } = useAppearance()
  const meta = TIER_META[tier] || TIER_META.branch_manager
  const Icon = meta.icon

  const [cfg, setCfg] = useState(initialConfig || null)
  const [selectedTarget, setSelectedTarget] = useState('')
  const [testEmail, setTestEmail] = useState('')
  const [extraTarget, setExtraTarget] = useState('')
  const [extraEmail, setExtraEmail] = useState('')
  const [extraLabel, setExtraLabel] = useState('')
  const [extraError, setExtraError] = useState('')

  const [saving, setSaving] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [sendingTest, setSendingTest] = useState(false)
  const [sendingAll, setSendingAll] = useState(false)
  const [confirmSendAll, setConfirmSendAll] = useState(false)

  const [previewHtml, setPreviewHtml] = useState('')
  const [previewTargetName, setPreviewTargetName] = useState('')
  const [msg, setMsg] = useState('')
  const [msgIsError, setMsgIsError] = useState(false)

  useEffect(() => {
    if (initialConfig) {
      setCfg(initialConfig)
    }
  }, [initialConfig])

  useEffect(() => {
    setConfirmSendAll(false)
    setPreviewHtml('')
    setPreviewTargetName('')
    setMsg('')
    setMsgIsError(false)
    setExtraError('')
  }, [tier])

  if (!cfg) {
    return (
      <section
        aria-label={meta.title}
        className={`rounded-2xl border p-5 text-xs ${
          isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-400' : 'bg-white border-slate-200 text-slate-500 shadow-xs'
        }`}
      >
        در حال بارگذاری تنظیمات {meta.title}…
      </section>
    )
  }

  const availableFields =
    Array.isArray(cfg.available_fields) && cfg.available_fields.length > 0
      ? cfg.available_fields
      : FALLBACK_FIELDS[tier] || FALLBACK_FIELDS.branch_manager

  const activeSections =
    Array.isArray(cfg.sections) && cfg.sections.length > 0
      ? cfg.sections
      : availableFields.filter((f) => f.default).map((f) => f.id)

  const resolvedRecipients = Array.isArray(cfg.resolved_recipients) ? cfg.resolved_recipients : []
  const excludedRecipients = Array.isArray(cfg.excluded_recipients) ? cfg.excluded_recipients : []
  const excludedRbacUsers = Array.isArray(cfg.excluded_rbac_users) ? cfg.excluded_rbac_users : []
  const missingEmailUsers = Array.isArray(cfg.missing_email_users) ? cfg.missing_email_users : []
  const availableTargets = Array.isArray(cfg.available_targets) ? cfg.available_targets : []
  const extraRecipients = Array.isArray(cfg.extra_recipients) ? cfg.extra_recipients : []

  const inputCls = isDark
    ? 'bg-black/30 border-white/10 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30'

  const subCardCls = isDark
    ? 'rounded-xl border border-white/10 bg-white/[0.02] p-3.5 space-y-3'
    : 'rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3'

  const toggleSection = (id) => {
    const exists = activeSections.includes(id)
    if (exists && activeSections.length <= 1) return
    const next = exists ? activeSections.filter((x) => x !== id) : [...activeSections, id]
    setCfg({ ...cfg, sections: next })
  }

  const addExtraRecipient = () => {
    const targetVal = (extraTarget || availableTargets[0] || '').trim()
    const emailVal = extraEmail.trim()
    const labelVal = extraLabel.trim()
    if (!targetVal) {
      setExtraError(`ابتدا یک ${meta.targetLabel} انتخاب یا وارد کنید.`)
      return
    }
    if (!emailVal || !emailVal.includes('@') || !emailVal.includes('.')) {
      setExtraError('نشانی ایمیل معتبر وارد کنید.')
      return
    }
    const duplicate = extraRecipients.some(
      (r) =>
        String(r.target || '').trim() === targetVal &&
        String(r.email || '').trim().toLowerCase() === emailVal.toLowerCase()
    )
    if (duplicate) {
      setExtraError('این گیرنده با همین محدوده قبلاً اضافه شده است.')
      return
    }
    setExtraError('')
    const nextExtras = [...extraRecipients, { target: targetVal, email: emailVal, label: labelVal }]
    setCfg({ ...cfg, extra_recipients: nextExtras })
    setExtraEmail('')
    setExtraLabel('')
  }

  const removeExtraRecipient = (idx) => {
    const targetItem = extraRecipients[idx]
    const nextExtras = extraRecipients.filter((_, i) => i !== idx)
    const nextResolved = targetItem
      ? resolvedRecipients.filter(
          (r) =>
            !(
              r.source === 'extra' &&
              String(r.email || '').trim().toLowerCase() === String(targetItem.email || '').trim().toLowerCase() &&
              Array.isArray(r.targets) &&
              r.targets.length === 1 &&
              r.targets[0] === targetItem.target
            )
        )
      : resolvedRecipients
    setCfg({ ...cfg, extra_recipients: nextExtras, resolved_recipients: nextResolved })
  }

  const removeResolvedRecipient = (rec) => {
    if (!rec) return
    if (rec.source === 'extra') {
      const targetStr = Array.isArray(rec.targets) ? rec.targets[0] : ''
      const emailLow = String(rec.email || '').trim().toLowerCase()
      const nextExtras = extraRecipients.filter(
        (item) =>
          !(
            String(item.target || '').trim() === String(targetStr || '').trim() &&
            String(item.email || '').trim().toLowerCase() === emailLow
          )
      )
      const nextResolved = resolvedRecipients.filter((r) => r !== rec)
      setCfg({ ...cfg, extra_recipients: nextExtras, resolved_recipients: nextResolved })
      return
    }
    const key = String(rec.username || rec.email || '').trim().toLowerCase()
    if (!key) return
    const nextExcludedKeys = excludedRbacUsers.includes(key) ? excludedRbacUsers : [...excludedRbacUsers, key]
    const nextResolved = resolvedRecipients.filter((r) => r !== rec)
    const alreadyInExcluded = excludedRecipients.some(
      (ex) => String(ex.username || ex.email || '').trim().toLowerCase() === key
    )
    const nextExcludedList = alreadyInExcluded ? excludedRecipients : [...excludedRecipients, rec]
    setCfg({
      ...cfg,
      excluded_rbac_users: nextExcludedKeys,
      resolved_recipients: nextResolved,
      excluded_recipients: nextExcludedList,
    })
  }

  const restoreExcludedRecipient = (ex) => {
    if (!ex) return
    const uKey = String(ex.username || '').trim().toLowerCase()
    const eKey = String(ex.email || '').trim().toLowerCase()
    const nextExcludedKeys = excludedRbacUsers.filter((k) => k !== uKey && k !== eKey)
    const nextExcludedList = excludedRecipients.filter((item) => item !== ex)
    const nextResolved =
      ex.email && String(ex.email).includes('@')
        ? [...resolvedRecipients, { ...ex, source: 'rbac' }]
        : resolvedRecipients
    setCfg({
      ...cfg,
      excluded_rbac_users: nextExcludedKeys,
      excluded_recipients: nextExcludedList,
      resolved_recipients: nextResolved,
    })
  }

  const buildPayload = () => ({
    enabled: Boolean(cfg.enabled),
    frequency: cfg.frequency || 'daily',
    schedule_hour: Math.min(23, Math.max(0, Number(cfg.schedule_hour ?? 8) || 0)),
    core: cfg.core || 'kg',
    sections: activeSections,
    top_n: Number(cfg.top_n || 8),
    custom_note: cfg.custom_note || '',
    auto_from_rbac: Boolean(cfg.auto_from_rbac),
    excluded_rbac_users: excludedRbacUsers,
    extra_recipients: extraRecipients,
  })

  const handleSave = async () => {
    setSaving(true)
    setMsg('')
    setMsgIsError(false)
    try {
      const updated = await send('PUT', `/admin/digest/tiers/${tier}`, buildPayload())
      setCfg(updated)
      onConfigUpdated?.(tier, updated)
      setMsg(`تنظیمات ${meta.title} با موفقیت ذخیره شد.`)
    } catch (e) {
      setMsgIsError(true)
      setMsg(`خطا در ذخیره تنظیمات: ${e?.message || e}`)
    } finally {
      setSaving(false)
    }
  }

  const handlePreview = async () => {
    setPreviewing(true)
    setMsg('')
    setMsgIsError(false)
    try {
      const res = await postJson(`/admin/digest/tiers/${tier}/send-now`, {
        ...buildPayload(),
        target: selectedTarget || undefined,
        preview_only: true,
      })
      setPreviewHtml(res?.preview_html || '')
      setPreviewTargetName(res?.target || selectedTarget || '')
      if (!res?.preview_html) {
        setMsgIsError(true)
        setMsg(res?.delivery?.detail || res?.detail || 'پیش‌نمایشی برای محدوده انتخاب‌شده تولید نشد.')
      }
    } catch (e) {
      setMsgIsError(true)
      setMsg(`خطا در ساخت پیش‌نمایش: ${e?.message || e}`)
    } finally {
      setPreviewing(false)
    }
  }

  const handleSendTest = async () => {
    const recipient = testEmail.trim()
    if (!recipient || !recipient.includes('@')) {
      setMsgIsError(true)
      setMsg('برای ارسال نمونه، ابتدا ایمیل آزمایشی معتبر وارد کنید.')
      return
    }
    setSendingTest(true)
    setMsg('')
    setMsgIsError(false)
    try {
      const res = await postJson(`/admin/digest/tiers/${tier}/send-now`, {
        ...buildPayload(),
        target: selectedTarget || undefined,
        preview_only: false,
        test_recipient: recipient,
      })
      const sentOk = res?.ok !== false && res?.delivery?.sent !== false
      setMsgIsError(!sentOk)
      setMsg(
        res?.delivery?.detail ||
          res?.detail ||
          (sentOk
            ? `ایمیل نمونه (${res?.target || selectedTarget || meta.targetLabel}) به ${recipient} ارسال شد.`
            : 'ارسال ایمیل نمونه ناموفق بود.')
      )
      if (res?.preview_html) {
        setPreviewHtml(res.preview_html)
        setPreviewTargetName(res?.target || selectedTarget || '')
      }
    } catch (e) {
      setMsgIsError(true)
      setMsg(`خطا در ارسال ایمیل نمونه: ${e?.message || e}`)
    } finally {
      setSendingTest(false)
    }
  }

  const handleSendAll = async () => {
    setSendingAll(true)
    setConfirmSendAll(false)
    setMsg('')
    setMsgIsError(false)
    try {
      const res = await postJson(`/admin/digest/tiers/${tier}/send-now`, {
        ...buildPayload(),
        preview_only: false,
      })
      const sentCount = res?.delivery?.sent_count ?? res?.sent_count ?? res?.last_sent_count ?? 0
      const failedCount = res?.delivery?.failed_count ?? res?.failed_count ?? 0
      const sentOk = res?.ok !== false && failedCount === 0 && res?.delivery?.sent !== false
      setMsgIsError(!sentOk)
      setMsg(
        res?.delivery?.detail ||
          res?.detail ||
          (sentOk
            ? `ارسال گروهی انجام شد (${fa(sentCount)} ایمیل موفق).`
            : `ارسال گروهی با خطا همراه بود (موفق: ${fa(sentCount)}، ناموفق: ${fa(failedCount)}).`)
      )
      if (res?.config) {
        setCfg(res.config)
        onConfigUpdated?.(tier, res.config)
      } else {
        onRefreshTiers?.()
      }
    } catch (e) {
      setMsgIsError(true)
      setMsg(`خطا در ارسال گروهی: ${e?.message || e}`)
    } finally {
      setSendingAll(false)
    }
  }

  return (
    <section
      aria-label={meta.title}
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
        isDark ? 'bg-[var(--sr-bg-surface)] border-white/10' : 'bg-white border-slate-200 shadow-xs'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div
            className={`mt-0.5 p-2 rounded-xl border ${
              isDark ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            <Icon size={16} />
          </div>
          <div>
            <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
              {meta.title}
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {meta.subtitle}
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
          <span>فعال‌سازی ارسال خودکار صبحگاهی</span>
        </label>
      </div>

      {/* Last Run Status Banner */}
      {(cfg.last_sent_at || cfg.last_status || cfg.last_error) && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl text-[11px] border ${
            cfg.last_error || cfg.last_status === 'error' || cfg.last_status === 'failed'
              ? isDark
                ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                : 'bg-rose-50 border-rose-200 text-rose-800'
              : isDark
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <CheckCircle2 size={13} />
            <span>
              آخرین وضعیت ارسال: {cfg.last_status || 'ثبت‌شده'}
              {typeof cfg.last_sent_count === 'number' ? ` — ${fa(cfg.last_sent_count)} گیرنده` : ''}
              {cfg.last_error ? ` (${cfg.last_error})` : ''}
            </span>
          </div>
          {cfg.last_sent_at && (
            <span className="tabular-nums opacity-85">{formatSentTime(cfg.last_sent_at)}</span>
          )}
        </div>
      )}

      {/* Schedule & Core Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-bold">دوره ارسال</span>
          <select
            value={cfg.frequency || 'daily'}
            onChange={(e) => setCfg({ ...cfg, frequency: e.target.value })}
            className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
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
            value={cfg.schedule_hour ?? 8}
            onChange={(e) => setCfg({ ...cfg, schedule_hour: Number(e.target.value) })}
            className={`w-full rounded-xl border px-3 py-2 tabular-nums ${inputCls}`}
          />
        </label>
        <label className="space-y-1">
          <span className="font-bold">هسته گزارش</span>
          <select
            value={cfg.core || 'kg'}
            onChange={(e) => setCfg({ ...cfg, core: e.target.value })}
            className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
          >
            <option value="kg">کوپا گستر (مویرگی)</option>
            <option value="ch">فروشگاه‌های زنجیره‌ای</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="font-bold">تعداد ردیف در نمودارهای برتر</span>
          <select
            value={cfg.top_n || 8}
            onChange={(e) => setCfg({ ...cfg, top_n: Number(e.target.value) })}
            className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
          >
            <option value={3}>۳ مورد برتر</option>
            <option value={5}>۵ مورد برتر</option>
            <option value={8}>۸ مورد برتر</option>
            <option value={10}>۱۰ مورد برتر</option>
            <option value={15}>۱۵ مورد برتر</option>
          </select>
        </label>
      </div>

      {/* Auto-Discovery & Resolved Recipients */}
      <div className={subCardCls}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(cfg.auto_from_rbac)}
              onChange={(e) => setCfg({ ...cfg, auto_from_rbac: e.target.checked })}
              className="accent-emerald-500"
            />
            <span>{meta.autoLabel}</span>
          </label>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
              isDark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            <UserCheck size={12} />
            <span>{fa(resolvedRecipients.length)} گیرنده آماده ارسال</span>
          </span>
        </div>

        {/* Resolved Recipients Table */}
        {resolvedRecipients.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr
                  className={`border-b text-[11px] ${
                    isDark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-500'
                  }`}
                >
                  <th className="py-1.5 px-2 font-bold">نام و نقش</th>
                  <th className="py-1.5 px-2 font-bold">ایمیل</th>
                  <th className="py-1.5 px-2 font-bold">محدوده {meta.targetPlural}</th>
                  <th className="py-1.5 px-2 font-bold">منبع</th>
                  <th className="py-1.5 px-2 font-bold text-center">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {resolvedRecipients.map((r, idx) => (
                  <tr
                    key={`${r.email}-${idx}`}
                    className={`border-b last:border-b-0 ${
                      isDark ? 'border-white/[0.06]' : 'border-slate-200/70'
                    }`}
                  >
                    <td className="py-2 px-2">
                      <span className={`font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                        {r.display_name || r.name || r.label || r.username || '—'}
                      </span>
                      {r.role && (
                        <span className={`mr-1.5 text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          ({r.role})
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 font-mono text-[11px]" dir="ltr">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{r.email}</span>
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex flex-wrap gap-1">
                        {(Array.isArray(r.targets) ? r.targets : []).map((t) => (
                          <span
                            key={t}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                              isDark ? 'bg-white/[0.07] text-slate-200' : 'bg-white border border-slate-200 text-slate-700'
                            }`}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                      {tier === 'business_manager' && Array.isArray(r.product_groups) && r.product_groups.length > 0 && (
                        <div className={`text-[10px] mt-1 ${isDark ? 'text-emerald-300/80' : 'text-emerald-700'}`}>
                          گروه‌های کالایی: {r.product_groups.join('، ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-2 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          r.source === 'extra'
                            ? isDark
                              ? 'bg-sky-500/15 text-sky-300'
                              : 'bg-sky-100 text-sky-800'
                            : isDark
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.source === 'extra' ? 'دستی' : 'خودکار RBAC'}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeResolvedRecipient(r)}
                        aria-label={`حذف گیرنده ${r.display_name || r.email}`}
                        title="حذف از فهرست ارسال این گزارش"
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                          isDark
                            ? 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/25 text-rose-300'
                            : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-700'
                        }`}
                      >
                        <Trash2 size={12} />
                        <span>حذف</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            هنوز گیرنده‌ای با ایمیل معتبر شناسایی نشده است. می‌توانید ایمیل کاربران را در تب «کاربران» ثبت کنید یا از بخش گیرندگان دستی زیر اضافه نمایید.
          </p>
        )}

        {/* Excluded Auto-Discovered RBAC Recipients (with Restore) */}
        {excludedRecipients.length > 0 && (
          <div
            className={`rounded-xl border px-3 py-2.5 text-[11px] space-y-1.5 ${
              isDark
                ? 'bg-slate-900/50 border-white/10 text-slate-300'
                : 'bg-slate-100/80 border-slate-200 text-slate-700'
            }`}
          >
            <div className="font-bold">
              حذف‌شده از ارسال خودکار ({fa(excludedRecipients.length)} کاربر — پس از کلیک «ذخیره تنظیمات» نهایی می‌شود):
            </div>
            <div className="flex flex-wrap gap-1.5">
              {excludedRecipients.map((ex, idx) => (
                <span
                  key={`${ex.username || ex.email}-${idx}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                    isDark ? 'bg-white/[0.04] border-white/10 text-slate-300' : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <span className="font-bold">{ex.display_name || ex.username}</span>
                  {ex.email && (
                    <span dir="ltr" className="font-mono text-[10px] opacity-75">
                      {ex.email}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => restoreExcludedRecipient(ex)}
                    aria-label={`بازگردانی ${ex.display_name || ex.username}`}
                    className={`inline-flex items-center gap-0.5 font-bold cursor-pointer transition-colors ${
                      isDark ? 'text-emerald-400 hover:text-emerald-300' : 'text-emerald-700 hover:text-emerald-800'
                    }`}
                  >
                    <RotateCcw size={11} />
                    <span>بازگردانی</span>
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Missing Email Users Amber Callout */}
        {missingEmailUsers.length > 0 && (
          <div
            role="status"
            className={`rounded-xl border px-3 py-2.5 text-[11px] space-y-1.5 ${
              isDark
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle size={14} className="text-amber-500 shrink-0" />
              <span>
                {fa(missingEmailUsers.length)} کاربر دارای نقش {meta.tabLabel} هنوز نشانی ایمیل ثبت‌شده ندارند و ایمیل صبحگاهی دریافت نمی‌کنند:
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {missingEmailUsers.map((u, idx) => (
                <span
                  key={`${u.username || u.display_name || u.name || idx}-${idx}`}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] ${
                    isDark
                      ? 'bg-amber-500/10 border-amber-500/25 text-amber-100'
                      : 'bg-white border-amber-200 text-amber-900'
                  }`}
                >
                  <strong className="font-bold">{u.display_name || u.name || u.username || '—'}</strong>
                  {u.role && <span className="opacity-75">({u.role})</span>}
                  {Array.isArray(u.targets) && u.targets.length > 0 && (
                    <span className="opacity-80">— {u.targets.join('، ')}</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Manual Extra Recipients */}
      <div className={subCardCls}>
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <span>گیرندگان دستی اضافه (اختیاری)</span>
          <span className={`text-[11px] font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            برای ارسال گزارش یک {meta.targetLabel} مشخص به ایمیل دلخواه
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
          <div className="sm:col-span-4">
            {availableTargets.length > 0 ? (
              <select
                value={extraTarget}
                onChange={(e) => setExtraTarget(e.target.value)}
                aria-label={`انتخاب ${meta.targetLabel} برای گیرنده دستی`}
                className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
              >
                <option value="">انتخاب {meta.targetLabel}…</option>
                {availableTargets.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={extraTarget}
                onChange={(e) => setExtraTarget(e.target.value)}
                placeholder={`نام ${meta.targetLabel}`}
                className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
              />
            )}
          </div>
          <div className="sm:col-span-4">
            <SearchableEmailSelect
              users={systemUsers}
              roles={systemRoles}
              tier={tier}
              value={extraEmail}
              onChange={(em, pickedUser) => {
                setExtraEmail(em)
                if (pickedUser?.display_name && !extraLabel) {
                  setExtraLabel(pickedUser.display_name)
                }
              }}
              placeholder="انتخاب یا جستجوی ایمیل کاربر…"
              ariaLabel="انتخاب ایمیل گیرنده دستی"
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="text"
              value={extraLabel}
              onChange={(e) => setExtraLabel(e.target.value)}
              placeholder="نام (اختیاری)"
              className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={addExtraRecipient}
              className={`w-full inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                isDark
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
                  : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
              }`}
            >
              <Plus size={13} />
              <span>افزودن</span>
            </button>
          </div>
        </div>

        {extraError && (
          <p className={`text-[11px] font-semibold ${isDark ? 'text-rose-400' : 'text-rose-600'}`}>
            {extraError}
          </p>
        )}

        {extraRecipients.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {extraRecipients.map((item, idx) => (
              <div
                key={`${item.target}-${item.email}-${idx}`}
                className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] ${
                  isDark ? 'bg-white/[0.04] border-white/10 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                }`}
              >
                <span className="font-bold">{item.target}</span>
                {item.label && <span className="opacity-70">({item.label})</span>}
                <span dir="ltr" className="font-mono opacity-85">
                  {item.email}
                </span>
                <button
                  type="button"
                  onClick={() => removeExtraRecipient(idx)}
                  aria-label={`حذف گیرنده ${item.email}`}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer transition-colors"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Customizable Report Fields */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="inline-flex items-center gap-1.5 font-bold">
            <SlidersHorizontal size={13} className="text-emerald-400" />
            <span>فیلدها و نمودارهای داخل ایمیل ({fa(activeSections.length)} بخش فعال)</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCfg({ ...cfg, sections: availableFields.map((f) => f.id) })}
              className={`text-[11px] font-semibold cursor-pointer ${
                isDark ? 'text-emerald-400 hover:text-emerald-300' : 'text-emerald-700 hover:text-emerald-800'
              }`}
            >
              انتخاب همه
            </button>
            <span className="text-slate-500">|</span>
            <button
              type="button"
              onClick={() =>
                setCfg({ ...cfg, sections: availableFields.filter((f) => f.default).map((f) => f.id) })
              }
              className={`text-[11px] font-semibold cursor-pointer ${
                isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              حالت پیش‌فرض
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {availableFields.map((field) => {
            const checked = activeSections.includes(field.id)
            return (
              <label
                key={field.id}
                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
                  checked
                    ? isDark
                      ? 'bg-emerald-500/10 border-emerald-500/35 text-slate-100'
                      : 'bg-emerald-50/70 border-emerald-300 text-slate-900'
                    : isDark
                      ? 'bg-white/[0.02] border-white/10 text-slate-400 hover:border-white/20'
                      : 'bg-slate-50/60 border-slate-200 text-slate-600 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleSection(field.id)}
                  className="mt-0.5 accent-emerald-500 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-snug">{field.label}</div>
                  <div className={`text-[11px] leading-relaxed mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {field.description}
                  </div>
                </div>
              </label>
            )
          })}
        </div>
      </div>

      {/* Custom Note */}
      <label className="block space-y-1 text-xs">
        <span className="font-bold">یادداشت مدیریتی بالای ایمیل (اختیاری)</span>
        <input
          type="text"
          value={cfg.custom_note || ''}
          onChange={(e) => setCfg({ ...cfg, custom_note: e.target.value })}
          placeholder={meta.notePlaceholder}
          maxLength={300}
          className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
        />
      </label>

      {/* Preview & Test Bar */}
      <div className={subCardCls}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-bold">انتخاب {meta.targetLabel} نمونه برای پیش‌نمایش و تست</span>
            <select
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2 ${inputCls}`}
            >
              <option value="">پیش‌فرض (اولین {meta.targetLabel} دارای داده)</option>
              {availableTargets.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1">
            <span className="font-bold block">ایمیل آزمایشی برای دریافت نمونه</span>
            <SearchableEmailSelect
              users={systemUsers}
              roles={systemRoles}
              tier={tier}
              value={testEmail}
              onChange={(em) => setTestEmail(em)}
              placeholder="انتخاب یا جستجوی ایمیل آزمایشی…"
              ariaLabel="ایمیل آزمایشی برای دریافت نمونه"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors disabled:opacity-50"
          >
            {saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات'}
          </button>

          <button
            type="button"
            onClick={handlePreview}
            disabled={previewing}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors disabled:opacity-50 ${
              isDark
                ? 'bg-white/[0.04] hover:bg-white/10 border-white/15 text-slate-200'
                : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
            }`}
          >
            <Eye size={13} />
            <span>{previewing ? 'در حال ساخت…' : 'پیش‌نمایش ایمیل'}</span>
          </button>

          <button
            type="button"
            onClick={handleSendTest}
            disabled={sendingTest}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors disabled:opacity-50 ${
              isDark
                ? 'bg-white/[0.05] hover:bg-white/10 border-white/15 text-emerald-300'
                : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
            }`}
          >
            <Send size={13} />
            <span>{sendingTest ? 'در حال ارسال…' : 'ارسال نمونه به ایمیل آزمایشی'}</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmSendAll(true)}
            disabled={sendingAll || resolvedRecipients.length === 0}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors disabled:opacity-50 ${
              isDark
                ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-200'
                : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
            }`}
          >
            <Mail size={13} />
            <span>{sendingAll ? 'در حال ارسال گروهی…' : 'ارسال فوری به همه گیرندگان'}</span>
          </button>
        </div>

        {/* Inline Confirmation for Send All */}
        {confirmSendAll && (
          <div
            role="alert"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              isDark
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-100'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle size={15} className="text-amber-500 shrink-0" />
              <span>
                آیا از ارسال فوری ایمیل اختصاصی به همه {fa(resolvedRecipients.length)} گیرنده ({meta.tabLabel}) مطمئن هستید؟
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSendAll}
                disabled={sendingAll}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white cursor-pointer transition-colors disabled:opacity-50"
              >
                بله، ارسال به همه
              </button>
              <button
                type="button"
                onClick={() => setConfirmSendAll(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/10 border-white/15 text-slate-200'
                    : 'bg-white hover:bg-slate-100 border-slate-300 text-slate-700'
                }`}
              >
                انصراف
              </button>
            </div>
          </div>
        )}

        {msg && (
          <p
            role="status"
            className={`text-xs font-semibold ${
              msgIsError
                ? isDark
                  ? 'text-rose-400'
                  : 'text-rose-600'
                : isDark
                  ? 'text-emerald-400'
                  : 'text-emerald-700'
            }`}
          >
            {msg}
          </p>
        )}
      </div>

      {/* Sandboxed HTML Preview */}
      {previewHtml && (
        <div
          className={`rounded-xl border overflow-hidden ${
            isDark ? 'border-white/15 bg-slate-950/40' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div
            className={`flex items-center justify-between px-3 py-2 text-xs font-bold border-b ${
              isDark ? 'border-white/10 text-slate-300' : 'border-slate-200 text-slate-700'
            }`}
          >
            <span>
              پیش‌نمایش {meta.title}
              {previewTargetName ? ` — ${previewTargetName}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setPreviewHtml('')}
              className="text-[11px] text-slate-400 hover:text-rose-400 cursor-pointer transition-colors"
            >
              بستن پیش‌نمایش
            </button>
          </div>
          <iframe
            title={`پیش‌نمایش ${meta.title}`}
            srcDoc={previewHtml}
            sandbox=""
            className="w-full h-[540px] bg-white border-0"
          />
        </div>
      )}
    </section>
  )
}

export function DigestReportsSection({ executiveCard, systemUsers: propUsers, systemRoles: propRoles }) {
  const { isDark } = useAppearance()
  const [activeTab, setActiveTab] = useState('executive')
  const [tiersData, setTiersData] = useState(null)
  const [loadingTiers, setLoadingTiers] = useState(false)
  const [tiersError, setTiersError] = useState('')
  const [fetchedUsers, setFetchedUsers] = useState([])
  const [fetchedRoles, setFetchedRoles] = useState([])

  const systemUsers = propUsers ?? fetchedUsers
  const systemRoles = propRoles ?? fetchedRoles

  useEffect(() => {
    if (propUsers && propRoles) return undefined
    let alive = true
    Promise.all([
      propUsers ? Promise.resolve(propUsers) : get('/admin/users').catch(() => []),
      propRoles ? Promise.resolve(propRoles) : get('/admin/roles').catch(() => []),
    ]).then(([uList, rList]) => {
      if (!alive) return
      if (!propUsers && Array.isArray(uList)) setFetchedUsers(uList)
      if (!propRoles && Array.isArray(rList)) setFetchedRoles(rList)
    })
    return () => {
      alive = false
    }
  }, [propUsers, propRoles])

  const loadTiers = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingTiers(true)
      setTiersError('')
    }
    try {
      const res = await get('/admin/digest/tiers')
      return { ok: true, data: res?.tiers ?? res ?? {} }
    } catch (e) {
      return { ok: false, error: e?.message || 'خطا در دریافت تنظیمات گزارش‌های صبحگاهی' }
    }
  }, [])

  useEffect(() => {
    let alive = true
    loadTiers({ silent: true }).then((result) => {
      if (!alive) return
      if (result.ok) {
        setTiersData(result.data)
      }
    })
    return () => {
      alive = false
    }
  }, [loadTiers])

  const handleRefreshTiers = useCallback(async () => {
    const result = await loadTiers({ silent: false })
    if (result.ok) {
      setTiersData(result.data)
    } else {
      setTiersError(result.error)
    }
    setLoadingTiers(false)
  }, [loadTiers])

  const handleSelectTab = useCallback(
    (tabId) => {
      setActiveTab(tabId)
      if (tabId !== 'executive' && !tiersData) {
        handleRefreshTiers()
      }
    },
    [tiersData, handleRefreshTiers]
  )

  const handleConfigUpdated = useCallback((tier, updated) => {
    setTiersData((prev) => ({ ...(prev || {}), [tier]: updated }))
  }, [])

  const tabs = [
    {
      id: 'executive',
      label: 'مدیران ارشد (Executive)',
      icon: ShieldCheck,
      badge: null,
    },
    {
      id: 'branch_manager',
      label: 'مدیران شعب',
      icon: Building2,
      badge: tiersData?.branch_manager?.enabled ? 'فعال' : null,
    },
    {
      id: 'supervisor',
      label: 'سرپرستان شعب',
      icon: Users,
      badge: tiersData?.supervisor?.enabled ? 'فعال' : null,
    },
    {
      id: 'vip',
      label: 'واحد VIP',
      icon: Crown,
      badge: tiersData?.vip?.enabled ? 'فعال' : null,
    },
    {
      id: 'business_manager',
      label: 'مدیران بیزینس',
      icon: Briefcase,
      badge: tiersData?.business_manager?.enabled ? 'فعال' : null,
    },
  ]

  return (
    <div className="space-y-3">
      {/* 3-Tab Switcher Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-2 ${
          isDark ? 'bg-[var(--sr-bg-surface)] border-white/10' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div role="tablist" aria-label="سطوح گزارش‌های صبحگاهی ایمیلی" className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const TabIcon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  isActive
                    ? isDark
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                      : 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                      ? 'text-slate-300 hover:bg-white/[0.06] border border-transparent'
                      : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                }`}
              >
                <TabIcon size={14} />
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                      isActive && !isDark
                        ? 'bg-white/20 text-white'
                        : isDark
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {activeTab !== 'executive' && (
          <button
            type="button"
            onClick={handleRefreshTiers}
            disabled={loadingTiers}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors disabled:opacity-50 ${
              isDark
                ? 'bg-white/[0.04] hover:bg-white/10 border-white/10 text-slate-300'
                : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
            }`}
          >
            <RefreshCw size={12} className={loadingTiers ? 'animate-spin' : ''} />
            <span>بروزرسانی گیرندگان</span>
          </button>
        )}
      </div>

      {activeTab !== 'executive' && tiersError && (
        <div
          role="alert"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            isDark
              ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          خطا در دریافت تنظیمات گزارش‌های سطوح مدیریت: {tiersError}
        </div>
      )}

      {activeTab === 'executive' && executiveCard}

      {activeTab === 'branch_manager' && (
        <TierDigestPanel
          tier="branch_manager"
          initialConfig={tiersData?.branch_manager || null}
          onConfigUpdated={handleConfigUpdated}
          onRefreshTiers={handleRefreshTiers}
          systemUsers={systemUsers}
          systemRoles={systemRoles}
        />
      )}

      {activeTab === 'supervisor' && (
        <TierDigestPanel
          tier="supervisor"
          initialConfig={tiersData?.supervisor || null}
          onConfigUpdated={handleConfigUpdated}
          onRefreshTiers={handleRefreshTiers}
          systemUsers={systemUsers}
          systemRoles={systemRoles}
        />
      )}

      {activeTab === 'vip' && (
        <TierDigestPanel
          tier="vip"
          initialConfig={tiersData?.vip || null}
          onConfigUpdated={handleConfigUpdated}
          onRefreshTiers={handleRefreshTiers}
          systemUsers={systemUsers}
          systemRoles={systemRoles}
        />
      )}

      {activeTab === 'business_manager' && (
        <TierDigestPanel
          tier="business_manager"
          initialConfig={tiersData?.business_manager || null}
          onConfigUpdated={handleConfigUpdated}
          onRefreshTiers={handleRefreshTiers}
          systemUsers={systemUsers}
          systemRoles={systemRoles}
        />
      )}
    </div>
  )
}

export default DigestReportsSection
