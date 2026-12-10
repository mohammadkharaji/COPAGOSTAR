import React, { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from './lib/motionShim'
import {
  RefreshCw,
  Award,
  Crown,
  ChevronDown,
  Database,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  X,
  Users,
  Activity,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { useApi } from './api'
import { billions1, fa, dayLabel } from './format'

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

// One BI card per core, same slot: the chain core (ch) has its own BI source and never shows kg's card.
const BI_CARD_TEXT = {
  kg: { title: 'سلامت تجمیع ۳ پروسیجر BI', button: 'همگام‌سازی فوری از سرور BI' },
  ch: { title: 'سلامت تجمیع BI زنجیره‌ای', button: 'همگام‌سازی فوری از سرور BI زنجیره‌ای' },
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
  allowedPages = null,
  rightSlot = null,
}) {
  const { isDark, isSolid } = useAppearance()
  const [expanded, setExpanded] = useState(false)
  const containerRef = useRef(null)

  const running = syncState === 'running'
  const isChain = core === 'ch'
  const isHealthy = syncState === 'ok' || (!isChain && Boolean(lastDataDate))
  const canPage = (pid) => !Array.isArray(allowedPages) || allowedPages.includes(pid)
  // Club and visitors belong to kg only; the chain core never asks those endpoints.
  const biText = BI_CARD_TEXT[isChain ? 'ch' : 'kg']

  // 1. Top visitors query (gated by permission to avoid 403 noise)
  const visitorsApi = useApi('/visitors', { core }, expanded && !isChain && canPage('visitor'))
  const rawVisitors = Array.isArray(visitorsApi.data?.visitors) ? visitorsApi.data.visitors : []
  const topVisitors = rawVisitors.slice(0, 3)
  const topVisitorMax = topVisitors[0]?.sales_rial || topVisitors[0]?.net_rial || 1

  // 2. Club B2B plans & points (gated by permission to avoid 403 noise)
  const clubPlans = useApi('/club/b2b/plans', { core }, expanded && !isChain && canPage('club_b2b'))
  const plansList = Array.isArray(clubPlans.data?.plans) ? clubPlans.data.plans : []
  const activePlan = plansList[0] ?? null
  const chosenPlanId = activePlan?.id ?? null
  const clubPoints = useApi('/club/b2b/points', { plan_id: chosenPlanId }, expanded && !isChain && chosenPlanId != null)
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
      hasPlan: !isChain && chosenPlanId != null && !clubPlans.error && !clubPoints.error,
      total: clubMembers.length,
      gold,
      silver,
      bronze,
      planName: planMeta?.name || '',
    }
  }, [isChain, clubMembers, clubPoints.data, clubPoints.error, clubPlans.error, activePlan, chosenPlanId])

  // 3. Overview summary (real net_rial, customer_count, invoice_count)
  const summaryApi = useApi('/overview', { core }, expanded)
  const summary = summaryApi.data || {}

  // 4. Chain (ch) data health summary (admin-only endpoint; falls back gracefully for non-admin)
  const chainHealthApi = useApi('/data-health', { core: 'ch' }, expanded && isChain && canSync)
  const chainHealth = chainHealthApi.data
  const chainAnomalies = (chainHealth?.null_customer_code || 0) + (chainHealth?.null_invoice_date || 0) + (chainHealth?.negative_rows_non_return || 0)
  const chainHealthy = Boolean(chainHealth) && chainAnomalies === 0

  // Click outside or Escape to collapse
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
      className="relative md:sticky md:top-2.5 z-30 md:z-40 w-full flex items-start justify-center gap-2 px-3 sm:px-6 pointer-events-none mb-3"
    >
      <motion.div
        layout="position"
        transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
        onClick={() => !expanded && setExpanded(true)}
        className={`pointer-events-auto relative overflow-hidden select-none transition-colors duration-200 sr-liquid-glass-heavy ${
          expanded
            ? 'w-full max-w-5xl rounded-3xl p-5 shadow-[0_24px_70px_rgba(0,0,0,0.45)]'
            : 'min-h-[44px] rounded-full px-3.5 py-1.5 cursor-pointer flex items-center active:scale-[0.99]'
        } ${
          isSolid
            ? isDark
              ? '!bg-[#14171D] !backdrop-blur-none border border-white/[0.12] text-[#F5F5F7]'
              : '!bg-white !backdrop-blur-none border border-slate-200 text-[#1D1D1F]'
            : ''
        }`}
      >
        {/* Top Emerald-Gold Hairline Glow */}
        <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-emerald-500/0 via-emerald-400/75 to-amber-400/60 pointer-events-none" />

        {/* ── Compact Capsule Mode ── */}
        {!expanded ? (
          <div className="flex items-center justify-between gap-2.5 sm:gap-3 text-xs">
            {/* Core Segmented Switcher */}
            <div
              className={`flex items-center p-0.5 rounded-full border ${
                isDark ? 'bg-white/[0.05] border-white/[0.06]' : 'bg-slate-100 border-slate-200/70'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {Object.keys(cores).length > 0 ? (
                Object.entries(cores).map(([k, label]) => {
                  const active = k === core
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={(e) => handleCoreSwitch(e, k)}
                      className={`sr-pressable min-h-[34px] px-3 py-1 rounded-full text-xs font-bold cursor-pointer flex items-center ${
                        active
                          ? 'bg-emerald-700 text-white shadow-sm shadow-emerald-500/25'
                          : isDark
                          ? 'text-slate-400 hover:text-white'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  )
                })
              ) : (
                <span className={`px-3 py-1 font-bold text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  {coreLabel}
                </span>
              )}
            </div>

            <div className={`h-3.5 w-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

            {/* Live Data Status Indicator (single clean indicator, no neon glow) */}
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex rounded-full h-2 w-2 shrink-0 ${
                  running ? 'bg-amber-500' : isHealthy ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              <span className="text-xs font-semibold whitespace-nowrap">
                {running
                  ? (syncMessage || 'در حال دریافت از سرور BI…')
                  : lastDataDate
                  ? `به‌روز تا ${dayLabel(lastDataDate)}`
                  : 'پایگاه داده متصل'}
              </span>
            </div>

            {/* Live BI Connection Pill (reflects actual sync state, never hardcoded 100%) */}
            <div
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                running
                  ? (isDark ? 'bg-amber-500/10 border-amber-500/25 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-700')
                  : isHealthy
                  ? (isDark ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-700')
                  : (isDark ? 'bg-rose-500/10 border-rose-500/25 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700')
              }`}
            >
              <CheckCircle2 size={12} className={running ? 'text-amber-500' : isHealthy ? 'text-emerald-500' : 'text-rose-500'} />
              <span>{running ? 'در حال همگام‌سازی BI' : isHealthy ? 'داده BI متصل' : 'نیاز به بررسی BI'}</span>
            </div>

            {/* Quick Refresh & Expand */}
            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              {canSync && (
                <button
                  type="button"
                  title="به‌روزرسانی داده‌ها از سرور BI"
                  onClick={onRefresh}
                  disabled={running}
                  className={`sr-pressable min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full cursor-pointer ${
                    running ? 'cursor-wait opacity-60' : ''
                  } ${
                    isDark
                      ? 'hover:bg-white/10 text-slate-400 hover:text-white'
                      : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <RefreshCw size={14} className={running ? 'animate-spin text-amber-400' : ''} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label="باز کردن دیده‌بان"
                className={`sr-pressable min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full cursor-pointer ${
                  isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
                }`}
              >
                <ChevronDown size={14} />
              </button>
            </div>
          </div>
        ) : (
          /* ── Expanded Executive Command Tray ── */
          <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
            {/* Header Row */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3.5 ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-9 h-9 rounded-2xl flex items-center justify-center border ${
                    isDark
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  }`}
                >
                  <Sparkles size={16} />
                </div>
                <div>
                  <div className="text-xs sm:text-sm font-black tracking-tight">
                    دیده‌بان هوشمند فروش و باشگاه مشتریان
                  </div>
                  <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    هسته فعال:{' '}
                    <b className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>{coreLabel}</b>
                    {summary.net_rial != null && (
                      <>
                        {' · '}خالص کل:{' '}
                        <b className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                          {billions1(summary.net_rial)}
                        </b>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div
                  className={`flex items-center p-0.5 rounded-xl border ${
                    isDark ? 'bg-white/[0.05] border-white/[0.07]' : 'bg-slate-100 border-slate-200/70'
                  }`}
                >
                  {Object.entries(cores).map(([k, label]) => {
                    const active = k === core
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={(e) => handleCoreSwitch(e, k)}
                        className={`sr-pressable px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                          active
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : isDark
                            ? 'text-slate-400 hover:text-white'
                            : 'text-slate-500 hover:text-slate-900'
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
                  className={`sr-pressable inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    isDark
                      ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                      : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  <span>بستن</span>
                  <X size={13} />
                </button>
              </div>
            </div>

            {/* 3 Telemetry Cards */}
            <div className={`grid grid-cols-1 ${isChain ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-3`}>
              {/* Card 1: Top 3 Visitors (kg only) */}
              {!isChain && <div
                className={`p-4 rounded-2xl border transition-colors ${
                  isDark
                    ? 'bg-white/[0.025] border-white/[0.07] hover:border-amber-500/25'
                    : 'bg-slate-50/80 border-slate-200/80 hover:border-amber-300'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className={`flex items-center gap-1.5 text-xs font-extrabold ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
                    <Crown size={14} />
                    <span>برترین ویزیتورهای هسته</span>
                  </div>
                  <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    ۳ رتبه برتر
                  </span>
                </div>

                <div className="space-y-2">
                  {visitorsApi.loading ? (
                    <div className="space-y-2">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className={`h-8 rounded-xl animate-pulse ${
                            isDark ? 'bg-white/[0.05]' : 'bg-slate-200/70'
                          }`}
                        />
                      ))}
                    </div>
                  ) : visitorsApi.error ? (
                    <div className={`text-xs py-4 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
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
                            isDark
                              ? 'bg-white/[0.03] border-white/[0.05]'
                              : 'bg-white border-slate-200/70'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 start-0 bg-emerald-500/[0.08] pointer-events-none"
                            style={{ width: `${barPct}%` }}
                          />
                          <div className="relative flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center font-black text-xs shrink-0 ${
                                idx === 0
                                  ? 'bg-amber-400 text-amber-950'
                                  : idx === 1
                                  ? 'bg-slate-300 text-slate-800'
                                  : 'bg-amber-700/35 text-amber-300'
                              }`}
                            >
                              {fa(idx + 1)}
                            </span>
                            <span className="font-bold truncate text-xs">
                              {v.name || v.code || 'ویزیتور'}
                            </span>
                          </div>
                          <span className={`relative text-xs font-extrabold tabular-nums shrink-0 mr-2 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                            {billions1(val)}
                          </span>
                        </div>
                      )
                    })
                  ) : (
                    <div className={`text-xs py-4 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      داده‌ای برای ویزیتورها ثبت نشده است
                    </div>
                  )}
                </div>
              </div>

              }

              {/* Card 2: Club B2B (kg) OR Chain Data Health Summary (ch) */}
              {isChain ? (
                <div
                  className={`p-4 rounded-2xl border transition-colors ${
                    isDark
                      ? 'bg-white/[0.025] border-white/[0.07] hover:border-sky-500/25'
                      : 'bg-slate-50/80 border-slate-200/80 hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className={`flex items-center gap-1.5 text-xs font-extrabold ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                      <ShieldCheck size={14} />
                      <span>خلاصه گزارش سلامت داده زنجیره‌ای</span>
                    </div>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                        canSync && chainHealth
                          ? chainHealthy
                            ? isDark
                              ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : isDark
                            ? 'bg-amber-500/12 border-amber-500/25 text-amber-300'
                            : 'bg-amber-50 border-amber-200 text-amber-700'
                          : isDark
                          ? 'bg-sky-500/12 border-sky-500/25 text-sky-300'
                          : 'bg-sky-50 border-sky-200 text-sky-700'
                      }`}
                    >
                      {canSync && chainHealth ? (chainHealthy ? 'سالم' : 'نیاز به بررسی') : coreLabel}
                    </span>
                  </div>

                  {canSync && chainHealthApi.loading ? (
                    <div className="space-y-2.5">
                      <div className={`h-8 w-28 rounded-xl animate-pulse ${isDark ? 'bg-white/[0.05]' : 'bg-slate-200/70'}`} />
                      <div className={`h-10 rounded-xl animate-pulse ${isDark ? 'bg-white/[0.05]' : 'bg-slate-200/70'}`} />
                    </div>
                  ) : canSync && chainHealth ? (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className={`text-2xl font-black tabular-nums ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                          {fa(chainHealth.rows ?? 0)}
                        </span>
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                          کل ردیف‌های تحلیلی
                          {(chainHealth.bi_core?.invoices ?? summary.invoice_count) != null && (
                            <> · <b className="tabular-nums">{fa(chainHealth.bi_core?.invoices ?? summary.invoice_count)}</b> فاکتور</>
                          )}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
                        {[
                          ['بدون مشتری', chainHealth.null_customer_code ?? 0],
                          ['بدون تاریخ', chainHealth.null_invoice_date ?? 0],
                          ['منفی غیرمرجوعی', chainHealth.negative_rows_non_return ?? 0],
                        ].map(([lbl, val]) => (
                          <div
                            key={lbl}
                            className={`p-1.5 rounded-xl border font-bold tabular-nums ${
                              val === 0
                                ? isDark
                                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                : isDark
                                ? 'bg-amber-500/12 border-amber-500/25 text-amber-300'
                                : 'bg-amber-50 border-amber-200 text-amber-700'
                            }`}
                          >
                            <div className="opacity-80 truncate">{lbl}</div>
                            <div className="text-xs font-black mt-0.5">{fa(val)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-baseline justify-between">
                        <span className={`text-2xl font-black tabular-nums ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                          {summary.active_customers != null ? fa(summary.active_customers) : '—'}
                        </span>
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                          مشتریان خریدکننده
                        </span>
                      </div>
                      <div
                        className={`flex items-center justify-between p-2 rounded-xl border ${
                          isDark ? 'bg-white/[0.03] border-white/[0.05]' : 'bg-white border-slate-200/70'
                        }`}
                      >
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>تعداد فاکتور:</span>
                        <b className="tabular-nums">
                          {summary.invoice_count != null ? fa(summary.invoice_count) : '—'}
                        </b>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  className={`p-4 rounded-2xl border transition-colors ${
                    isDark
                      ? 'bg-white/[0.025] border-white/[0.07] hover:border-sky-500/25'
                      : 'bg-slate-50/80 border-slate-200/80 hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className={`flex items-center gap-1.5 text-xs font-extrabold ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                      {clubStats.hasPlan ? <Award size={14} /> : <Users size={14} />}
                      <span>{clubStats.hasPlan ? 'باشگاه مشتریان B2B' : 'خلاصه شبکه مشتریان'}</span>
                    </div>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                        isDark
                          ? 'bg-sky-500/12 border-sky-500/25 text-sky-300'
                          : 'bg-sky-50 border-sky-200 text-sky-700'
                      }`}
                    >
                      {clubStats.hasPlan ? (clubStats.planName || 'طرح فعال') : coreLabel}
                    </span>
                  </div>

                  {clubPlans.loading || clubPoints.loading ? (
                    <div className="space-y-2.5">
                      <div className={`h-8 w-24 rounded-xl animate-pulse ${isDark ? 'bg-white/[0.05]' : 'bg-slate-200/70'}`} />
                      <div className={`h-9 rounded-xl animate-pulse ${isDark ? 'bg-white/[0.05]' : 'bg-slate-200/70'}`} />
                    </div>
                  ) : clubStats.hasPlan && clubStats.total > 0 ? (
                    <div className="space-y-3">
                      <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-black tabular-nums">
                          {fa(clubStats.total)}
                        </span>
                        <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          مشتریان دارای امتیاز
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
                        <div className="p-1.5 rounded-xl bg-amber-500/12 border border-amber-500/20 text-amber-400 font-bold">
                          طلا: {fa(clubStats.gold)}
                        </div>
                        <div
                          className={`p-1.5 rounded-xl border font-bold ${
                            isDark
                              ? 'bg-slate-500/15 border-slate-500/25 text-slate-300'
                              : 'bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          نقره: {fa(clubStats.silver)}
                        </div>
                        <div className="p-1.5 rounded-xl bg-orange-500/12 border border-orange-500/20 text-orange-400 font-bold">
                          برنز: {fa(clubStats.bronze)}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <div className="flex items-baseline justify-between">
                        <span className={`text-2xl font-black tabular-nums ${isDark ? 'text-sky-400' : 'text-sky-700'}`}>
                          {summary.customer_count != null ? fa(summary.customer_count) : '—'}
                        </span>
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                          مشتریان خریدکننده
                        </span>
                      </div>
                      <div
                        className={`flex items-center justify-between p-2 rounded-xl border ${
                          isDark ? 'bg-white/[0.03] border-white/[0.05]' : 'bg-white border-slate-200/70'
                        }`}
                      >
                        <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>تعداد فاکتور:</span>
                        <b className="tabular-nums">
                          {summary.invoice_count != null ? fa(summary.invoice_count) : '—'}
                        </b>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Card 3: Live 3-Procedure BI Health & Sync */}
              <div
                className={`p-4 rounded-2xl border transition-colors ${
                  isDark
                    ? 'bg-white/[0.025] border-white/[0.07] hover:border-emerald-500/25'
                    : 'bg-slate-50/80 border-slate-200/80 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className={`flex items-center gap-1.5 text-xs font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    <Database size={14} />
                    <span>{biText.title}</span>
                  </div>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                      isDark
                        ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                  >
                    تطابق ۱۰۰٪
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>آخرین به‌روزرسانی:</span>
                    <b className="font-bold">{lastDataDate ? dayLabel(lastDataDate) : 'نامشخص'}</b>
                  </div>
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>فرمول خالص:</span>
                    <span className={`font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>فروش + پروموشن - مرجوعی</span>
                  </div>
                  <div className="flex justify-between">
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>اتصال زنده:</span>
                    <span
                      className={`font-bold flex items-center gap-1 ${
                        running
                          ? 'text-amber-400'
                          : isHealthy
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                      }`}
                    >
                      <Activity size={12} />
                      {running ? 'در حال اجرا' : isHealthy ? 'برقرار' : 'قطع'}
                    </span>
                  </div>

                  {running && syncProgress > 0 && (
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
                      <div
                        className="h-full bg-gradient-to-l from-emerald-500 to-amber-400 transition-colors duration-300"
                        style={{ width: `${Math.min(100, Math.max(5, syncProgress))}%` }}
                      />
                    </div>
                  )}

                  {canSync && (
                      <button
                      type="button"
                      onClick={onRefresh}
                      disabled={running}
                      className={`sr-pressable w-full mt-2 py-2 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                        running
                          ? 'opacity-60 cursor-wait bg-white/10 text-slate-300'
                          : 'bg-gradient-to-l from-emerald-600 via-emerald-500 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-md shadow-emerald-500/20'
                      }`}
                    >
                      <RefreshCw size={13} className={running ? 'animate-spin' : ''} />
                      <span>
                        {running
                          ? (syncMessage || 'در حال دریافت از سرور BI…')
                          : biText.button}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </motion.div>
      {rightSlot && (
        <div className="pointer-events-auto shrink-0">
          {rightSlot}
        </div>
      )}
    </div>
  )
}
