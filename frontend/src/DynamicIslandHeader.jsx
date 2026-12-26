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
  Sliders,
  Bookmark,
  FileText,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { useApi } from './api'
import { fa, dayLabel } from './format'

const BI_CARD_TEXT = {
  kg: { title: 'سلامت تجمیع ۳ پروسیجر BI', button: 'همگام‌سازی فوری از سرور BI' },
  ch: { title: 'سلامت تجمیع BI زنجیره‌ای', button: 'همگام‌سازی فوری از سرور BI زنجیره‌ای' },
}

const DENSITY_LABELS = {
  airy: 'راحت',
  standard: 'استاندارد',
  analyst: 'تحلیل‌گر',
}

export default function DynamicIslandHeader({
  page = '',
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
  helpSlot = null,
  onOpenCommand = null,
  boardroom = false,
  onToggleBoardroom = null,
  onOpenStory = null,
  onOpenBoardPack = null,
  savedViewsContent = null,
}) {
  const { isDark, density, cycleDensity } = useAppearance()
  const [expanded, setExpanded] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [morphing, setMorphing] = useState(false)
  const containerRef = useRef(null)
  const toolsRef = useRef(null)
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
  const failed = syncState === 'failed'
  const isHealthy = !failed && (syncState === 'ok' || (!isChain && Boolean(lastDataDate)))
  const biText = BI_CARD_TEXT[isChain ? 'ch' : 'kg']

  const chainHealthApi = useApi('/data-health', { core: 'ch' }, expanded && isChain && canSync)
  const chainHealth = chainHealthApi.data
  const chainAnomalies =
    (chainHealth?.null_customer_code || 0) +
    (chainHealth?.null_invoice_date || 0) +
    (chainHealth?.negative_rows_non_return || 0)
  const chainHealthy = Boolean(chainHealth) && chainAnomalies === 0

  useEffect(() => {
    if (!expanded && !toolsOpen) return undefined
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setExpanded(false)
        setToolsOpen(false)
      } else if (toolsRef.current && !toolsRef.current.contains(e.target)) {
        setToolsOpen(false)
      }
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setExpanded(false)
        setToolsOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [expanded, toolsOpen])

  const handleCoreSwitch = (e, targetCore) => {
    e.stopPropagation()
    if (setCore && targetCore !== core) setCore(targetCore)
  }

  const coreLabel = cores[core] || (core === 'kg' ? 'کوپا گستر' : 'زنجیره‌ای')
  const hasTools = Boolean(onOpenStory || cycleDensity || onToggleBoardroom || onOpenBoardPack || savedViewsContent || canSync)

  return (
    <div
      ref={containerRef}
      className={`relative md:sticky md:top-2.5 z-30 w-full flex flex-wrap sm:flex-nowrap ${expanded ? 'items-start' : 'items-center'} justify-center gap-2 px-2 sm:px-6 pointer-events-none mb-3`}
    >
      <div
        onClick={() => !expanded && setExpanded(true)}
        className={`pointer-events-auto relative select-none transition-colors duration-200 sr-liquid-glass-heavy max-w-full ${
          morphing ? 'ag-island-morph' : ''
        } ${
          expanded
            ? 'w-full max-w-3xl rounded-3xl p-4 sm:p-5 shadow-[0_24px_70px_rgba(0,0,0,0.45)] overflow-hidden'
            : 'max-sm:w-full min-h-[44px] rounded-2xl sm:rounded-full px-2.5 sm:px-3.5 py-1.5 cursor-pointer flex items-center overflow-visible'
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
          <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 text-xs max-sm:w-full min-w-0">
            {/* 1. Core Switcher */}
            <div
              data-tour="core-switcher"
              className={`flex items-center p-0.5 rounded-full border shrink-0 ${
                isDark ? 'bg-white/[0.05] border-white/[0.08]' : 'bg-slate-100 border-slate-200/80'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {Object.keys(cores).length > 0 ? (
                Object.entries(cores).map(([k, label]) => {
                  const active = k === core
                  const locked = page === 'admin' && !active
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={locked}
                      title={locked ? 'در صفحه مدیریت، تنظیمات هر هسته از طریق زبانه‌های همین صفحه انجام می‌شود' : undefined}
                      onClick={(e) => {
                        if (!locked) handleCoreSwitch(e, k)
                      }}
                      className={`sr-pressable sr-focus-ring min-h-[34px] px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold flex items-center whitespace-nowrap ${
                        locked
                          ? 'opacity-45 cursor-not-allowed text-slate-400'
                          : active
                            ? k === 'ch'
                              ? 'bg-sky-700 text-white shadow-sm shadow-sky-600/25 cursor-pointer'
                              : 'bg-emerald-700 text-white shadow-sm shadow-emerald-600/25 cursor-pointer'
                            : isDark
                              ? 'text-slate-300 hover:text-white cursor-pointer'
                              : 'text-slate-700 hover:text-slate-900 cursor-pointer'
                      }`}
                    >
                      {label}
                    </button>
                  )
                })
              ) : (
                <span className={`px-3 py-1 font-bold text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                  {coreLabel}
                </span>
              )}
            </div>

            <div className={`hidden sm:block h-3.5 w-px ${isDark ? 'bg-white/10' : 'bg-slate-300'}`} />

            {/* 2. Compact Status + Expand Sentinel */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <span
                className={`inline-flex rounded-full h-2 w-2 shrink-0 ${
                  running ? 'bg-amber-500 ag-sync-pulse' : isHealthy ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
              />
              <span className="text-xs font-semibold whitespace-nowrap truncate max-w-[155px] sm:max-w-none">
                {running
                  ? syncMessage || 'در حال دریافت از سرور BI…'
                  : failed
                  ? 'همگام‌سازی ناموفق'
                  : lastDataDate
                  ? `به‌روز تا ${dayLabel(lastDataDate)}`
                  : 'پایگاه داده متصل'}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setToolsOpen(false)
                  setExpanded(true)
                }}
                aria-label="باز کردن دیده‌بان"
                title="جزئیات سلامت داده و همگام‌سازی"
                className={`sr-pressable sr-focus-ring min-w-[32px] min-h-[32px] flex items-center justify-center rounded-full cursor-pointer shrink-0 ${
                  isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200/70 text-slate-700'
                }`}
              >
                <ChevronDown size={14} />
              </button>
            </div>

            {/* 3. Quick Command + 4. Tools Menu + Help (+ Mobile inline rightSlot) */}
            <div className="flex items-center max-sm:justify-between max-sm:w-full gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-1.5 shrink-0">
              {onOpenCommand && (
                <button
                  type="button"
                  data-tour="command-palette"
                  title="فرمان سریع (Ctrl+K)"
                  aria-label="فرمان سریع"
                  onClick={onOpenCommand}
                  className={`sr-pressable sr-focus-ring hidden sm:inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-full text-xs font-bold cursor-pointer border ${
                    isDark
                      ? 'bg-white/[0.06] hover:bg-white/12 border-white/12 text-slate-200'
                      : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-700'
                  }`}
                >
                  <Command size={12} />
                  <span className="font-mono">K</span>
                </button>
              )}

              {hasTools && (
                <div className="relative inline-flex items-center" ref={toolsRef} data-tour="header-tools">
                  <button
                    type="button"
                    data-header-tools-btn
                    onClick={() => setToolsOpen((v) => !v)}
                    aria-expanded={toolsOpen}
                    aria-haspopup="menu"
                    className={`sr-pressable sr-focus-ring inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-full text-xs font-bold cursor-pointer border ${
                      toolsOpen
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : isDark
                        ? 'bg-white/[0.06] hover:bg-white/12 border-white/12 text-slate-200'
                        : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Sliders size={12} />
                    <span>ابزارها</span>
                    <ChevronDown size={12} className={`transition-transform duration-150 ${toolsOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {toolsOpen && (
                    <div
                      role="menu"
                      aria-label="ابزارهای نمایش و همگام‌سازی"
                      data-header-tools-menu
                      style={{ transformOrigin: 'top right' }}
                      className="sr-liquid-glass-heavy sr-popover-enter absolute right-0 sm:right-auto sm:left-0 top-full mt-2 z-50 w-[min(18rem,calc(100vw-2rem))] rounded-2xl p-2 space-y-1 text-right"
                    >
                      {onOpenStory && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsOpen(false)
                            onOpenStory()
                          }}
                          className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                            isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Sparkles size={14} className="text-emerald-600 dark:text-emerald-400" />
                            <span>مرور ۶۰ ثانیه‌ای نبض امروز</span>
                          </span>
                        </button>
                      )}

                      {cycleDensity && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={cycleDensity}
                          className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                            isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Rows3 size={14} className="text-sky-600 dark:text-sky-400" />
                            <span>چگالی نمایش</span>
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-xs ${isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-200/80 text-slate-700'}`}>
                            {DENSITY_LABELS[density] || 'استاندارد'}
                          </span>
                        </button>
                      )}

                      {onToggleBoardroom && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsOpen(false)
                            onToggleBoardroom()
                          }}
                          className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                            isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <Tv size={14} className="text-violet-600 dark:text-violet-400" />
                            <span>حالت ارائه هیئت‌مدیره</span>
                          </span>
                          <span className="font-mono text-xs text-[var(--sr-text-secondary)]">Alt+P</span>
                        </button>
                      )}

                      {onOpenBoardPack && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setToolsOpen(false)
                            onOpenBoardPack()
                          }}
                          className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                            isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <FileText size={14} className="text-emerald-600 dark:text-emerald-400" />
                            <span>گزارش رسمی هیئت‌مدیره (PDF)</span>
                          </span>
                        </button>
                      )}

                      {canSync && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={running}
                          onClick={() => {
                            setToolsOpen(false)
                            onRefresh?.()
                          }}
                          className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60 ${
                            isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <RefreshCw size={14} className={`text-emerald-600 dark:text-emerald-400 ${running ? 'animate-spin' : ''}`} />
                            <span>{running ? 'در حال همگام‌سازی…' : 'همگام‌سازی فوری BI'}</span>
                          </span>
                        </button>
                      )}

                      {savedViewsContent && (
                        <div className={`pt-2 mt-1 border-t ${isDark ? 'border-white/10' : 'border-slate-200/80'}`}>
                          <div className="flex items-center gap-1.5 px-2 pb-1.5 text-xs font-bold text-[var(--sr-text-secondary)]">
                            <Bookmark size={12} />
                            <span>نماهای ذخیره‌شده</span>
                          </div>
                          <div className="px-1">{savedViewsContent}</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
              {helpSlot}
              </div>
              {rightSlot && (
                <div className="flex sm:hidden items-center shrink-0">
                  {rightSlot}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3 ${isDark ? 'border-white/[0.08]' : 'border-slate-200/80'}`}>
              <div>
                <div className="text-xs sm:text-sm font-black">وضعیت داده و همگام‌سازی BI</div>
                <div className="text-xs text-[var(--sr-text-secondary)]">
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
                      className={`sr-pressable sr-focus-ring px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        k === core
                          ? k === 'ch'
                            ? 'bg-sky-700 text-white shadow-xs'
                            : 'bg-emerald-700 text-white shadow-xs'
                          : isDark
                          ? 'text-slate-300 hover:text-white'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className={`sr-pressable sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    isDark ? 'bg-white/[0.05] border-white/[0.1] text-slate-200' : 'bg-slate-100 border-slate-200 text-slate-700'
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
                  <div className={`flex items-center gap-1.5 text-xs font-extrabold mb-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                    <ShieldCheck size={14} />
                    <span>باشگاه مشتریان B2B</span>
                  </div>
                  <div className="text-xs text-[var(--sr-text-secondary)]">
                    جزئیات امتیازات و جوایز در صفحه اختصاصی باشگاه مشتریان و باشگاه ویزیتورها در دسترس است.
                  </div>
                </div>
              ) : (
                <div className={`p-4 rounded-2xl border ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50/80 border-slate-200/80'}`}>
                  <div className={`flex items-center gap-1.5 text-xs font-extrabold mb-2 ${isDark ? 'text-cyan-400' : 'text-cyan-800'}`}>
                    <Activity size={14} />
                    <span>خلاصه گزارش سلامت داده زنجیره‌ای</span>
                  </div>
                  {!canSync ? (
                    <div className="text-xs text-[var(--sr-text-secondary)]">
                      {lastDataDate ? `به‌روز تا ${dayLabel(lastDataDate)}` : 'وضعیت دسترسی ویژه مدیر سامانه'}
                    </div>
                  ) : chainHealthApi.loading && !chainHealth ? (
                    <div className="text-xs text-[var(--sr-text-secondary)]">در حال بررسی سلامت داده زنجیره‌ای…</div>
                  ) : chainHealth ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[var(--sr-text-secondary)]">وضعیت کیفیت داده:</span>
                        <b className={chainHealthy ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                          {chainHealthy ? 'سالم' : `${fa(chainAnomalies)} مورد نیازمند بررسی`}
                        </b>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--sr-text-secondary)]">رکوردها:</span>
                        <b className="tabular-nums">{fa(chainHealth.rows ?? 0)}</b>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--sr-text-secondary)]">مشتریان:</span>
                        <b className="tabular-nums">{fa(chainHealth.customers ?? 0)}</b>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--sr-text-secondary)]">داده‌ای برای نمایش وجود ندارد.</div>
                  )}
                </div>
              )}

              <div className={`p-4 rounded-2xl border space-y-2.5 ${isDark ? 'bg-white/[0.025] border-white/[0.07]' : 'bg-slate-50/80 border-slate-200/80'}`}>
                <div className={`flex items-center justify-between text-xs font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-800'}`}>
                  <span className="flex items-center gap-1.5"><Database size={14} />{biText.title}</span>
                  {!failed && <ShieldCheck size={14} />}
                </div>
                {failed && (
                  <p role="status" className="text-xs text-rose-700 dark:text-rose-300">
                    همگام‌سازی ناموفق بود. {lastDataDate && `آخرین داده تا ${dayLabel(lastDataDate)}`}
                  </p>
                )}
                {running && (
                  <div className="w-full h-1.5 rounded-full bg-amber-500/20 overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full transition-[width]" style={{ width: `${Math.max(syncProgress || 15, 15)}%` }} />
                  </div>
                )}
                {canSync && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    disabled={running}
                    className={`sr-pressable sr-focus-ring w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer border ${
                      running
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/30 cursor-wait'
                        : isDark
                        ? 'bg-emerald-600/25 hover:bg-emerald-600/35 text-emerald-300 border-emerald-500/35'
                        : 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700'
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
        <div className="pointer-events-auto hidden sm:flex items-center shrink-0">
          {rightSlot}
        </div>
      )}
    </div>
  )
}
