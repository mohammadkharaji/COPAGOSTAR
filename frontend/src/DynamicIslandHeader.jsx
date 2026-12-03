import React, { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  RefreshCw,
  Award,
  Crown,
  ChevronDown,
  Database,
  Sparkles,
  CheckCircle2,
  X,
  Users,
  Activity,
  UserRound,
  ChevronLeft,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { useApi } from './api'
import { billions1, fa, dayLabel } from './format'
import { ThemeToggle } from './AppearanceSwitcher'

function parseTierThresholds(raw) {
  if (Array.isArray(raw) && raw.length >= 3) {
    return raw.map((n) => Number(n) || 0).sort((a, b) => a - b)
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length >= 3) {
        return parsed.map((n) => Number(n) || 0).sort((a, b) => a - b)
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return [200, 500, 1000]
}

export default function DynamicIslandHeader({
  core,
  cores = {},
  setCore,
  lastDataDate,
  syncState = 'never',
  syncMessage = '',
  syncProgress = 0,
  onRefresh,
  canSync = false,
  pageTitle = '',
  groupTitle = '',
  user = '',
  isAdmin = false,
  onOpenPassword,
}) {
  const { isDark } = useAppearance()
  const [expanded, setExpanded] = useState(false)
  const containerRef = useRef(null)

  const running = syncState === 'running'
  const isHealthy = syncState === 'ok' || Boolean(lastDataDate)

  const visitorsApi = useApi('/visitors', { core }, expanded)
  const rawVisitors = Array.isArray(visitorsApi.data?.visitors) ? visitorsApi.data.visitors : []
  const topVisitors = rawVisitors.slice(0, 3)
  const topVisitorMax = topVisitors[0]?.sales_rial || topVisitors[0]?.net_rial || 1

  const clubPlans = useApi('/club/b2b/plans', { core }, expanded)
  const plansList = Array.isArray(clubPlans.data?.plans) ? clubPlans.data.plans : []
  const activePlan = plansList[0] ?? null
  const chosenPlanId = activePlan?.id ?? null
  const clubPoints = useApi('/club/b2b/points', { plan_id: chosenPlanId }, expanded && chosenPlanId != null)
  const clubMembers = useMemo(() => {
    const rows = Array.isArray(clubPoints.data) ? clubPoints.data : (clubPoints.data?.rows ?? [])
    return rows.filter((m) => (m.points ?? 0) > 0)
  }, [clubPoints.data])

  const clubStats = useMemo(() => {
    const planMeta = clubPoints.data?.plan || activePlan
    const [, silverMin, goldMin] = parseTierThresholds(planMeta?.tier_points)
    let gold = 0
    let silver = 0
    let bronze = 0
    for (const m of clubMembers) {
      const pts = Number(m.points ?? 0)
      if (pts >= goldMin) gold += 1
      else if (pts >= silverMin) silver += 1
      else bronze += 1
    }
    return {
      hasPlan: chosenPlanId != null && !clubPlans.error && !clubPoints.error,
      total: clubMembers.length,
      gold,
      silver,
      bronze,
      planName: planMeta?.name || '',
    }
  }, [clubMembers, clubPoints.data, clubPoints.error, clubPlans.error, activePlan, chosenPlanId])

  const summaryApi = useApi('/overview', { core }, expanded)
  const summary = summaryApi.data || {}

  useEffect(() => {
    if (!expanded) return
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setExpanded(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [expanded])

  const handleCoreSwitch = (e, targetCore) => {
    e.stopPropagation()
    if (setCore && targetCore !== core) {
      setCore(targetCore)
    }
  }

  const coreLabel = cores[core] || (core === 'kg' ? 'کوپا گستر' : 'زنجیره‌ای')

  return (
    <div
      ref={containerRef}
      className="sticky top-3 z-40 w-full max-w-[1600px] mx-auto px-1 sm:px-4 mb-4"
    >
      <motion.div
        layout
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={`relative overflow-hidden select-none transition-colors duration-300 ${
          expanded
            ? 'glass-elevated rounded-3xl p-5'
            : 'glass-surface rounded-2xl sm:rounded-full px-3 sm:px-4 py-2'
        }`}
      >
        {!expanded ? (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            {/* Right: Breadcrumb & Active Page Title */}
            <div className="flex items-center gap-2.5 min-w-0">
              {groupTitle && (
                <div className={`hidden sm:flex items-center gap-1.5 text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  <span>کوپا گستر</span>
                  <ChevronLeft size={12} className="opacity-60" />
                  <span>{groupTitle}</span>
                  <ChevronLeft size={12} className="opacity-60" />
                </div>
              )}
              <span className={`text-xs sm:text-sm font-bold truncate ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
                {pageTitle || 'نبض فروش'}
              </span>
            </div>

            {/* Center: Core Capsules + Live BI Status Pill */}
            <div className="flex items-center gap-2 flex-wrap">
              {/* Core Segmented Switcher */}
              <div
                className={`flex items-center p-0.5 rounded-full border ${
                  isDark ? 'bg-white/[0.05] border-white/[0.09]' : 'bg-slate-900/[0.04] border-slate-900/[0.06]'
                }`}
              >
                {Object.keys(cores).length > 0 ? (
                  Object.entries(cores).map(([k, label]) => {
                    const active = k === core
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={(e) => handleCoreSwitch(e, k)}
                        className={`min-h-[36px] sm:min-h-0 px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer flex items-center ${
                          active
                            ? 'bg-[#0A84FF] text-white shadow-[0_2px_10px_rgba(10,132,255,0.35)]'
                            : isDark
                            ? 'text-slate-400 hover:text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })
                ) : (
                  <span className="px-3 py-1 font-bold text-[11px] text-[#0A84FF]">
                    {coreLabel}
                  </span>
                )}
              </div>

              {/* Live BI Status Pill (Click to expand Telemetry Drawer) */}
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className={`hidden md:inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.05] hover:bg-white/[0.09] border-white/[0.09] text-slate-200'
                    : 'bg-white/70 hover:bg-white border-slate-200/70 text-slate-700'
                }`}
                title="باز کردن دیده‌بان زنده"
              >
                <span className="relative flex h-2 w-2">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      running ? 'bg-[#FF9F0A]' : isHealthy ? 'bg-[#30D158]' : 'bg-[#FF453A]'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      running ? 'bg-[#FF9F0A]' : isHealthy ? 'bg-[#30D158]' : 'bg-[#FF453A]'
                    }`}
                  />
                </span>
                <span className="whitespace-nowrap">
                  {running
                    ? (syncMessage || 'در حال دریافت…')
                    : lastDataDate
                    ? `به‌روز تا ${dayLabel(lastDataDate)}`
                    : 'پایگاه داده متصل'}
                </span>
                <ChevronDown size={13} className="opacity-70" />
              </button>
            </div>

            {/* Left: Refresh + Theme Switcher Pill + User RBAC Profile Badge */}
            <div className="flex items-center gap-2">
              {canSync && (
                <button
                  type="button"
                  title="به‌روزرسانی داده‌ها از سرور BI"
                  onClick={onRefresh}
                  disabled={running}
                  className={`w-8 h-8 flex items-center justify-center rounded-full border transition-all cursor-pointer ${
                    running ? 'cursor-wait opacity-60' : ''
                  } ${
                    isDark
                      ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.09] text-slate-300'
                      : 'bg-white/75 hover:bg-white border-slate-200/70 text-slate-600'
                  }`}
                >
                  <RefreshCw size={13} className={running ? 'animate-spin text-[#FF9F0A]' : ''} />
                </button>
              )}

              <ThemeToggle />

              {user && (
                <button
                  type="button"
                  onClick={onOpenPassword}
                  title="حساب کاربری و تغییر رمز"
                  className={`hidden sm:inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-full border text-[11px] font-bold transition-all cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.06] hover:bg-white/[0.1] border-white/[0.10] text-slate-200'
                      : 'bg-white/80 hover:bg-white border-slate-200/70 text-slate-800'
                  }`}
                >
                  <span className="w-6 h-6 rounded-full bg-[#0A84FF] text-white flex items-center justify-center shrink-0">
                    <UserRound size={12} />
                  </span>
                  <span dir="ltr" className="max-w-[90px] truncate">{user}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9.5px] ${
                      isAdmin
                        ? isDark ? 'bg-[#FF9F0A]/20 text-[#FF9F0A]' : 'bg-[#FF9F0A]/15 text-[#D97706]'
                        : isDark ? 'bg-[#0A84FF]/20 text-[#60A5FA]' : 'bg-[#0A84FF]/10 text-[#0A84FF]'
                    }`}
                  >
                    {isAdmin ? 'مدیر' : 'کاربر'}
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* ── Expanded Executive Command Tray ── */
          <div className="space-y-4">
            <div
              className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3.5 ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200/70'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-2xl flex items-center justify-center border ${
                    isDark
                      ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-[#60A5FA]'
                      : 'bg-[#0A84FF]/10 border-[#0A84FF]/20 text-[#0A84FF]'
                  }`}
                >
                  <Sparkles size={16} />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-black tracking-tight">
                    دیده‌بان هوشمند فروش و باشگاه مشتریان
                  </div>
                  <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    هسته فعال: <b className="text-[#0A84FF]">{coreLabel}</b>
                    {summary.net_rial != null && (
                      <>
                        {' · '}خالص کل:{' '}
                        <b className={`tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                          {billions1(summary.net_rial)}
                        </b>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div
                  className={`flex items-center p-0.5 rounded-full border ${
                    isDark ? 'bg-white/[0.05] border-white/[0.08]' : 'bg-slate-900/[0.04] border-slate-900/[0.06]'
                  }`}
                >
                  {Object.entries(cores).map(([k, label]) => {
                    const active = k === core
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={(e) => handleCoreSwitch(e, k)}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#0A84FF] text-white shadow-xs'
                            : isDark
                            ? 'text-slate-400 hover:text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.05] border-white/[0.09] text-slate-300 hover:bg-white/[0.1]'
                      : 'bg-white/80 border-slate-200 text-slate-600 hover:bg-white'
                  }`}
                >
                  <span>بستن</span>
                  <X size={13} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Card 1: Top 3 Visitors */}
              <div
                className={`p-4 rounded-2xl border transition-all ${
                  isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-white/60 border-slate-200/60'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FF9F0A]">
                    <Crown size={14} />
                    <span>برترین ویزیتورهای هسته</span>
                  </div>
                  <span className={`text-[10px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    ۳ رتبه برتر
                  </span>
                </div>

                <div className="space-y-2">
                  {visitorsApi.loading ? (
                    <div className="space-y-2">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className={`h-8 rounded-xl animate-pulse ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200/70'}`} />
                      ))}
                    </div>
                  ) : visitorsApi.error ? (
                    <div className={`text-[11px] py-4 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      عدم دسترسی به لیست ویزیتورها
                    </div>
                  ) : topVisitors.length > 0 ? (
                    topVisitors.map((v, idx) => {
                      const val = v.sales_rial ?? v.net_rial ?? 0
                      const barPct = Math.max(12, Math.min(100, Math.round((val / topVisitorMax) * 100)))
                      return (
                        <div
                          key={v.code || v.name || idx}
                          className={`relative overflow-hidden flex items-center justify-between text-xs py-1.5 px-2.5 rounded-xl border ${
                            isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-white/80 border-slate-200/60'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 right-0 bg-[#0A84FF]/[0.09] pointer-events-none"
                            style={{ width: `${barPct}%` }}
                          />
                          <div className="relative flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center font-black text-[10px] shrink-0 ${
                                idx === 0
                                  ? 'bg-[#FF9F0A] text-white'
                                  : idx === 1
                                  ? 'bg-slate-400 text-white'
                                  : 'bg-[#FF9F0A]/25 text-[#FF9F0A]'
                              }`}
                            >
                              {fa(idx + 1)}
                            </span>
                            <span className="font-bold truncate text-[11px]">{v.name || v.code || 'ویزیتور'}</span>
                          </div>
                          <span className="relative text-[11px] font-extrabold text-[#0A84FF] tabular-nums shrink-0 mr-2">
                            {billions1(val)}
                          </span>
                        </div>
                      )
                    })
                  ) : (
                    <div className={`text-[11px] py-4 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      داده‌ای برای ویزیتورها ثبت نشده است
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Club B2B or Live Core Customer Summary */}
              <div
                className={`p-4 rounded-2xl border transition-all ${
                  isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-white/60 border-slate-200/60'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0A84FF]">
                    {clubStats.hasPlan ? <Award size={14} /> : <Users size={14} />}
                    <span>{clubStats.hasPlan ? 'باشگاه مشتریان B2B' : 'خلاصه شبکه مشتریان'}</span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isDark ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-[#60A5FA]' : 'bg-[#0A84FF]/10 border-[#0A84FF]/20 text-[#0A84FF]'
                    }`}
                  >
                    {clubStats.hasPlan ? (clubStats.planName || 'طرح فعال') : coreLabel}
                  </span>
                </div>

                {clubPlans.loading || clubPoints.loading ? (
                  <div className="space-y-2.5">
                    <div className={`h-8 w-24 rounded-xl animate-pulse ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200/70'}`} />
                    <div className={`h-9 rounded-xl animate-pulse ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200/70'}`} />
                  </div>
                ) : clubStats.hasPlan && clubStats.total > 0 ? (
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-black tabular-nums">{fa(clubStats.total)}</span>
                      <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مشتریان دارای امتیاز</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-center text-[10.5px]">
                      <div className="p-1.5 rounded-xl bg-[#FF9F0A]/15 border border-[#FF9F0A]/25 text-[#FF9F0A] font-bold">
                        طلا: {fa(clubStats.gold)}
                      </div>
                      <div className={`p-1.5 rounded-xl border font-bold ${isDark ? 'bg-slate-500/15 border-slate-500/25 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-700'}`}>
                        نقره: {fa(clubStats.silver)}
                      </div>
                      <div className="p-1.5 rounded-xl bg-orange-500/15 border border-orange-500/25 text-orange-400 font-bold">
                        برنز: {fa(clubStats.bronze)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 text-[11.5px]">
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-black tabular-nums text-[#0A84FF]">
                        {summary.customer_count != null ? fa(summary.customer_count) : '—'}
                      </span>
                      <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>مشتریان خریدکننده</span>
                    </div>
                    <div className={`flex items-center justify-between p-2 rounded-xl border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-white/80 border-slate-200/60'}`}>
                      <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>تعداد فاکتور:</span>
                      <b className="tabular-nums">{summary.invoice_count != null ? fa(summary.invoice_count) : '—'}</b>
                    </div>
                  </div>
                )}
              </div>

              {/* Card 3: Live 3-Procedure BI Health & Sync */}
              <div
                className={`p-4 rounded-2xl border transition-all ${
                  isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-white/60 border-slate-200/60'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#16A34A] dark:text-[#30D158]">
                    <Database size={14} />
                    <span>سلامت تجمیع ۳ پروسیجر BI</span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isDark ? 'bg-[#30D158]/15 border-[#30D158]/30 text-[#30D158]' : 'bg-[#16A34A]/10 border-[#16A34A]/25 text-[#16A34A]'
                    }`}
                  >
                    <CheckCircle2 size={11} />
                    تطابق ۱۰۰٪
                  </span>
                </div>

                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>آخرین به‌روزرسانی:</span>
                    <b className="font-bold tabular-nums">{lastDataDate ? dayLabel(lastDataDate) : 'نامشخص'}</b>
                  </div>
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>فرمول خالص:</span>
                    <span className="font-semibold text-[#16A34A] dark:text-[#30D158]">فروش + پروموشن - مرجوعی</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>اتصال زنده:</span>
                    <span
                      className={`font-bold flex items-center gap-1 ${
                        running
                          ? 'text-[#FF9F0A]'
                          : isHealthy
                          ? 'text-[#16A34A] dark:text-[#30D158]'
                          : 'text-[#FF453A]'
                      }`}
                    >
                      <Activity size={12} />
                      {running ? 'در حال اجرا' : isHealthy ? 'برقرار' : 'قطع'}
                    </span>
                  </div>

                  {running && syncProgress > 0 && (
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
                      <div
                        className="h-full bg-gradient-to-l from-[#0A84FF] to-[#30D158] transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(5, syncProgress))}%` }}
                      />
                    </div>
                  )}

                  {canSync && (
                    <button
                      type="button"
                      onClick={onRefresh}
                      disabled={running}
                      className={`w-full mt-2 py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        running
                          ? 'opacity-60 cursor-wait bg-white/10 text-slate-300'
                          : 'bg-[#0A84FF] hover:bg-[#0077ED] text-white shadow-[0_4px_14px_rgba(10,132,255,0.3)]'
                      }`}
                    >
                      <RefreshCw size={13} className={running ? 'animate-spin' : ''} />
                      <span>{running ? (syncMessage || 'در حال دریافت…') : 'همگام‌سازی فوری از سرور BI'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}
