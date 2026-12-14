import { useState, useRef, useEffect } from 'react'
import {
  RefreshCw,
  ChevronDown,
  Database,
  ShieldCheck,
  CheckCircle2,
  X,
  Activity,
  Command,
  Rows3,
  Sparkles,
  Tv,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { useApi } from './api'
import { fa, dayLabel } from './format'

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
  rightSlot = null,
  onOpenCommand = null,
  boardroom = false,
  onToggleBoardroom = null,
  onOpenStory = null,
}) {
  const { isDark, isSolid, density, cycleDensity } = useAppearance()
  const [expanded, setExpanded] = useState(false)
  const [morphing, setMorphing] = useState(false)
  const containerRef = useRef(null)
  const prevCoreRef = useRef(core)

  useEffect(() => {
    if (prevCoreRef.current !== core) {
      prevCoreRef.current = core
      setMorphing(true)
      const t = setTimeout(() => setMorphing(false), 380)
      return () => clearTimeout(t)
    }
  }, [core])

  const running = syncState === 'running'
  const isChain = core === 'ch'
  const isHealthy = syncState === 'ok' || (!isChain && Boolean(lastDataDate))
  const biText = BI_CARD_TEXT[isChain ? 'ch' : 'kg']

  const chainHealthApi = useApi('/data-health', { core: 'ch' }, expanded && isChain && canSync)
  const chainHealth = chainHealthApi.data
  const chainAnomalies =
    (chainHealth?.null_customer_code || 0) +
    (chainHealth?.null_invoice_date || 0) +
    (chainHealth?.negative_rows_non_return || 0)
  const chainHealthy = Boolean(chainHealth) && chainAnomalies === 0

  useEffect(() => {
    if (!expanded) return
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setExpanded(false)
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') setExpanded(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [expanded])

  const handleCoreSwitch = (e, targetCore) => {
    e.stopPropagation()
    if (setCore && targetCore !== core) setCore(targetCore)
  }

  const coreLabel = cores[core] || (core === 'kg' ? 'کوپا گستر' : 'زنجیره‌ای')

  return (
    <div
      ref={containerRef}
      className="relative md:sticky md:top-2.5 z-30 md:z-40 w-full flex items-start justify-center gap-2 px-3 sm:px-6 pointer-events-none mb-3"
    >
      <div
        onClick={() => !expanded && setExpanded(true)}
        className={`pointer-events-auto relative overflow-hidden select-none transition-colors duration-200 sr-liquid-glass-heavy ${
          morphing ? 'ag-island-morph' : ''
        } ${
          expanded
            ? 'w-full max-w-3xl rounded-3xl p-5 shadow-[0_24px_70px_rgba(0,0,0,0.45)]'
            : 'min-h-[44px] rounded-full px-3.5 py-1.5 cursor-pointer flex items-center'
        } ${
          isSolid
            ? isDark
              ? '!bg-[var(--sr-bg-surface)] !backdrop-blur-none border border-white/[0.12] text-[#F5F5F7]'
              : '!bg-white !backdrop-blur-none border border-slate-200 text-[#1D1D1F]'
            : ''
        }`}
      >
        {running && !expanded && (
          <div aria-hidden="true" className="absolute inset-x-4 top-0 h-[2px] bg-amber-500/20 overflow-hidden rounded-full">
            <div
              className="h-full bg-gradient-to-l from-amber-400 to-emerald-400 transition-[width] duration-300"
              style={{ width: `${Math.max(syncProgress || 18, 18)}%` }}
            />
          </div>
        )}
        {!expanded ? (
          <div className="flex items-center justify-between gap-2.5 sm:gap-3 text-xs">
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
                          ? k === 'ch'
                            ? 'bg-sky-600 text-white shadow-sm shadow-sky-500/30'
                            : 'bg-emerald-700 text-white shadow-sm shadow-emerald-500/25'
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

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex rounded-full h-2 w-2 shrink-0 ${
                  running ? 'bg-amber-500 ag-sync-pulse' : isHealthy ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              <span className="text-xs font-semibold whitespace-nowrap">
                {running
                  ? syncMessage || 'در حال دریافت از سرور BI…'
                  : lastDataDate
                  ? `به‌روز تا ${dayLabel(lastDataDate)}`
                  : 'پایگاه داده متصل'}
              </span>
            </div>

            <div
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                running
                  ? isDark
                    ? 'bg-amber-500/10 border-amber-500/25 text-amber-300'
                    : 'bg-amber-50 border-amber-200 text-amber-700'
                  : isHealthy
                  ? isDark
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : isDark
                  ? 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              <CheckCircle2 size={12} className={running ? 'text-amber-500' : isHealthy ? 'text-emerald-500' : 'text-rose-500'} />
              <span>{running ? 'در حال همگام‌سازی BI' : isHealthy ? 'داده BI متصل' : 'نیاز به بررسی BI'}</span>
            </div>

            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
              {onOpenStory && (
                <button
                  type="button"
                  title="مرور ۶۰ ثانیه‌ای نبض امروز"
                  aria-label="مرور ۶۰ ثانیه‌ای نبض امروز"
                  onClick={onOpenStory}
                  className={`sr-pressable hidden sm:inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-full text-[11px] font-bold cursor-pointer border ${
                    isDark
                      ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/30 text-emerald-300'
                      : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                  }`}
                >
                  <Sparkles size={12} />
                  <span>۶۰ث</span>
                </button>
              )}
              {cycleDensity && (
                <button
                  type="button"
                  title={`چگالی نمایش: ${density === 'airy' ? 'راحت' : density === 'analyst' ? 'تحلیل‌گر' : 'استاندارد'}`}
                  aria-label="تغییر چگالی نمایش"
                  onClick={cycleDensity}
                  className={`sr-pressable hidden sm:inline-flex items-center justify-center min-w-[32px] min-h-[32px] rounded-full cursor-pointer border ${
                    density === 'analyst'
                      ? 'bg-sky-600 text-white border-sky-500'
                      : density === 'airy'
                      ? 'bg-violet-600 text-white border-violet-500'
                      : isDark
                      ? 'bg-white/[0.05] hover:bg-white/10 border-white/10 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200/70 border-slate-200 text-slate-600'
                  }`}
                >
                  <Rows3 size={13} />
                </button>
              )}
              {onToggleBoardroom && (
                <button
                  type="button"
                  title="حالت ارائه هیئت‌مدیره (Alt+P)"
                  aria-label="حالت ارائه هیئت‌مدیره"
                  onClick={onToggleBoardroom}
                  className={`sr-pressable hidden sm:inline-flex items-center justify-center min-w-[32px] min-h-[32px] rounded-full cursor-pointer border ${
                    boardroom
                      ? 'bg-emerald-600 text-white border-emerald-500'
                      : isDark
                      ? 'bg-white/[0.05] hover:bg-white/10 border-white/10 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200/70 border-slate-200 text-slate-600'
                  }`}
                >
                  <Tv size={13} />
                </button>
              )}
              {onOpenCommand && (
                <button
                  type="button"
                  title="فرمان سریع (Ctrl+K)"
                  aria-label="فرمان سریع"
                  onClick={onOpenCommand}
                  className={`sr-pressable hidden sm:inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-full text-[11px] font-bold cursor-pointer border ${
                    isDark
                      ? 'bg-white/[0.05] hover:bg-white/10 border-white/10 text-slate-300'
                      : 'bg-slate-100 hover:bg-slate-200/70 border-slate-200 text-slate-600'
                  }`}
                >
                  <Command size={12} />
                  <span className="font-mono">K</span>
                </button>
              )}
              {canSync && (
                <button
                  type="button"
                  title="به‌روزرسانی داده‌ها از سرور BI"
                  aria-label="به‌روزرسانی داده‌ها از سرور BI"
                  onClick={onRefresh}
                  disabled={running}
                  className={`sr-pressable min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full cursor-pointer ${
                    running ? 'cursor-wait opacity-60' : ''
                  } ${isDark ? 'hover:bg-white/10 text-slate-400 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-900'}`}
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
          <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3 ${isDark ? 'border-white/[0.08]' : 'border-slate-200/80'}`}>
              <div>
                <div className="text-xs sm:text-sm font-black">وضعیت داده و همگام‌سازی BI</div>
                <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  هسته فعال: <b className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>{coreLabel}</b>
                  {lastDataDate ? ` · به‌روز تا ${dayLabel(lastDataDate)}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className={`flex items-center p-0.5 rounded-xl border ${isDark ? 'bg-white/[0.05] border-white/[0.07]' : 'bg-slate-100 border-slate-200/70'}`}>
                  {Object.entries(cores).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={(e) => handleCoreSwitch(e, k)}
                      className={`sr-pressable px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        k === core ? 'bg-emerald-700 text-white shadow-xs' : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className={`sr-pressable inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    isDark ? 'bg-white/[0.04] border-white/[0.08] text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <span>بستن</span>
                  <X size={13} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {!isChain ? (
                <div className={`p-4 rounded-2xl border ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50/80 border-slate-200/80'}`}>
                  <div className={`flex items-center gap-1.5 text-xs font-extrabold mb-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    <ShieldCheck size={14} />
                    <span>باشگاه مشتریان B2B</span>
                  </div>
                  <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    جزئیات امتیازات و جوایز در صفحه اختصاصی باشگاه مشتریان و باشگاه ویزیتورها در دسترس است.
                  </div>
                </div>
              ) : (
                <div className={`p-4 rounded-2xl border ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50/80 border-slate-200/80'}`}>
                  <div className={`flex items-center gap-1.5 text-xs font-extrabold mb-2 ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
                    <Activity size={14} />
                    <span>خلاصه گزارش سلامت داده زنجیره‌ای</span>
                  </div>
                  {!canSync ? (
                    <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {lastDataDate ? `به‌روز تا ${dayLabel(lastDataDate)}` : 'وضعیت دسترسی ویژه مدیر سامانه'}
                    </div>
                  ) : chainHealthApi.loading && !chainHealth ? (
                    <div className="text-xs text-slate-400">در حال بررسی سلامت داده زنجیره‌ای…</div>
                  ) : chainHealth ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>وضعیت کیفیت داده:</span>
                        <b className={chainHealthy ? 'text-emerald-500' : 'text-amber-500'}>
                          {chainHealthy ? 'سالم' : `${fa(chainAnomalies)} مورد نیازمند بررسی`}
                        </b>
                      </div>
                      <div className="flex justify-between">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>رکوردها:</span>
                        <b className="tabular-nums">{fa(chainHealth.rows ?? 0)}</b>
                      </div>
                      <div className="flex justify-between">
                        <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>مشتریان:</span>
                        <b className="tabular-nums">{fa(chainHealth.customers ?? 0)}</b>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-slate-400">داده‌ای برای نمایش وجود ندارد.</div>
                  )}
                </div>
              )}

              <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50/80 border-slate-200/80'}`}>
                <div className={`flex items-center justify-between text-xs font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  <span className="flex items-center gap-1.5"><Database size={14} />{biText.title}</span>
                  <ShieldCheck size={14} />
                </div>
                {running && (
                  <div className="w-full h-1.5 rounded-full bg-amber-500/20 overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full transition-[background-color,border-color,color,transform,opacity]" style={{ width: `${Math.max(syncProgress || 15, 15)}%` }} />
                  </div>
                )}
                {canSync && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={running}
                    className={`sr-pressable w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer border ${
                      running
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30 cursor-wait'
                        : isDark
                        ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border-emerald-500/35'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600'
                    }`}
                  >
                    <RefreshCw size={13} className={running ? 'animate-spin' : ''} />
                    <span>{running ? 'در حال همگام‌سازی…' : biText.button}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {rightSlot && (
        <div className="pointer-events-auto flex items-center shrink-0 pt-0.5">
          {rightSlot}
        </div>
      )}
    </div>
  )
}
