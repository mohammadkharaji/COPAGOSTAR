import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Award,
  Building2,
  Crown,
  Layers,
  Medal,
  Moon,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa1, fa2, faDigits } from '../format'

const GLARE_MAP = {
  emerald: 'rgba(16, 185, 129, 0.16)',
  violet: 'rgba(139, 92, 246, 0.16)',
  sky: 'rgba(14, 165, 233, 0.16)',
  amber: 'rgba(245, 158, 11, 0.16)',
  rose: 'rgba(244, 63, 94, 0.16)',
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * SpatialTiltCard — Zero-dependency CSS 3D magnetic tilt + specular glare card.
 * Keeps content opaque (Apple HIG content-layer discipline) while adding tactile Z-depth.
 */
export function SpatialTiltCard({
  children,
  className = '',
  glare = 'emerald',
  maxTilt = 4.5,
  style,
  ...rest
}) {
  const ref = useRef(null)

  const handleMove = useCallback(
    (e) => {
      const el = ref.current
      if (!el || prefersReducedMotion()) return
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const px = (e.clientX - rect.left) / rect.width
      const py = (e.clientY - rect.top) / rect.height
      const rx = (0.5 - py) * maxTilt * 2
      const ry = (px - 0.5) * maxTilt * 2
      el.style.setProperty('--ag-rx', `${rx.toFixed(2)}deg`)
      el.style.setProperty('--ag-ry', `${ry.toFixed(2)}deg`)
      el.style.setProperty('--ag-ty', '-2px')
      el.style.setProperty('--ag-gx', `${(px * 100).toFixed(1)}%`)
      el.style.setProperty('--ag-gy', `${(py * 100).toFixed(1)}%`)
      el.style.setProperty('--ag-glare-op', '1')
    },
    [maxTilt],
  )

  const handleLeave = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--ag-rx', '0deg')
    el.style.setProperty('--ag-ry', '0deg')
    el.style.setProperty('--ag-ty', '0px')
    el.style.setProperty('--ag-glare-op', '0')
  }, [])

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`ag-spatial-card ${className}`}
      style={{
        '--ag-glare-color': GLARE_MAP[glare] || GLARE_MAP.emerald,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  )
}

/**
 * CoreHorizonGlow — Subtle circadian ambient horizon light that shifts between kg (Emerald) and ch (Cyan).
 */
export function CoreHorizonGlow({ core = 'kg' }) {
  const hour = typeof Date !== 'undefined' ? new Date().getHours() : 10
  const circadian = hour >= 6 && hour < 12 ? 'morning' : hour >= 12 && hour < 18 ? 'afternoon' : 'night'
  return <div aria-hidden="true" className="ag-core-horizon" data-core={core} data-circadian={circadian} />
}

const WAREHOUSE_PALETTE = {
  central: { top: '#A78BFA', left: '#8B5CF6', right: '#5B21B6', glow: 'rgba(139,92,246,0.35)', tag: 'مرکزی' },
  branch: { top: '#34D399', left: '#10B981', right: '#047857', glow: 'rgba(16,185,129,0.35)', tag: 'شعبه' },
  chain_sales: { top: '#38BDF8', left: '#0EA5E9', right: '#0369A1', glow: 'rgba(14,165,233,0.35)', tag: 'زنجیره‌ای' },
  central_payam: { top: '#22D3EE', left: '#06B6D4', right: '#0E7490', glow: 'rgba(6,182,212,0.35)', tag: 'پیام/گیشا' },
  factory: { top: '#FBBF24', left: '#F59E0B', right: '#B45309', glow: 'rgba(245,158,11,0.35)', tag: 'کارخانه' },
  special_old_price: { top: '#FB923C', left: '#F97316', right: '#C2410C', glow: 'rgba(249,115,22,0.35)', tag: 'قیمت قدیم' },
  special_unsellable: { top: '#FB7185', left: '#F43F5E', right: '#BE123C', glow: 'rgba(244,63,94,0.38)', tag: 'غیرقابل فروش' },
  consignment: { top: '#E879F9', left: '#D946EF', right: '#A21CAF', glow: 'rgba(217,70,239,0.32)', tag: 'امانی' },
}

/**
 * IsometricWarehouseDeck — Upright 3-face 3D isometric carton pillars with crisp Persian labels.
 * Uses square-root height scaling so both central and branch warehouses remain clearly legible.
 */
export function IsometricWarehouseDeck({
  warehouses = [],
  selectedCode = '',
  onSelect,
  kindLabels = {},
}) {
  const { isDark } = useAppearance()
  const [hoveredCode, setHoveredCode] = useState(null)

  const topItems = useMemo(() => {
    return [...warehouses]
      .filter((w) => Number(w.sellable_carton ?? 0) > 0 || Number(w.on_hand_carton ?? 0) > 0)
      .sort((a, b) => Number(b.sellable_carton ?? b.on_hand_carton ?? 0) - Number(a.sellable_carton ?? a.on_hand_carton ?? 0))
      .slice(0, 10)
  }, [warehouses])

  if (topItems.length === 0) return null

  const maxCarton = Math.max(...topItems.map((w) => Number(w.sellable_carton ?? w.on_hand_carton ?? 0)), 1)
  const activeItem =
    topItems.find((w) => w.warehouse_code === (hoveredCode || selectedCode)) || topItems[0]

  return (
    <section
      aria-label="نمای ایزومتریک سه‌بعدی انبارها"
      className={`rounded-2xl border p-4 sm:p-5 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.36)]'
          : 'bg-white border-slate-200/90 shadow-[0_6px_24px_rgba(15,23,42,0.05)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
            <Layers size={16} />
          </span>
          <div>
            <h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              نمای ایزومتریک موجودی انبارها
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              ارتفاع ستون‌ها متناسب با موجودی کارتن است · برای فیلتر روی هر انبار کلیک کنید
            </p>
          </div>
        </div>

        {activeItem && (
          <div
            className={`flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-xl border text-xs ${
              isDark
                ? 'bg-white/[0.04] border-white/[0.08] text-slate-200'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <span className="font-bold flex items-center gap-1.5">
              <Building2 size={13} className="text-violet-400" />
              {activeItem.warehouse_name}
            </span>
            <span className={`tabular-nums font-extrabold ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>
              {fa1(activeItem.sellable_carton ?? activeItem.on_hand_carton)} کارتن
            </span>
            <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              {billions1(activeItem.estimated_value_rial)} م.ر
            </span>
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
              {kindLabels[activeItem.warehouse_kind] || activeItem.warehouse_kind}
            </span>
          </div>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2 sm:gap-2.5 sm:min-w-[680px] lg:min-w-0 items-end pt-3">
          {topItems.map((w, idx) => {
            const val = Number(w.sellable_carton ?? w.on_hand_carton ?? 0)
            const totalCarton = topItems.reduce((acc, item) => acc + Number(item.sellable_carton ?? item.on_hand_carton ?? 0), 0) || 1
            const sharePct = Math.round((val / totalCarton) * 100)
            const ratio = Math.sqrt(Math.max(0, val) / maxCarton)
            const bodyH = Math.round(24 + ratio * 86) // 24..110 in SVG units
            const baseY = 128
            const topY = baseY - bodyH
            const palette = WAREHOUSE_PALETTE[w.warehouse_kind] || WAREHOUSE_PALETTE.branch
            const selected = selectedCode === w.warehouse_code
            const active = selected || hoveredCode === w.warehouse_code

            return (
              <button
                key={w.warehouse_code}
                type="button"
                data-selected={selected ? 'true' : 'false'}
                onMouseEnter={() => setHoveredCode(w.warehouse_code)}
                onMouseLeave={() => setHoveredCode(null)}
                onFocus={() => setHoveredCode(w.warehouse_code)}
                onClick={() => onSelect?.(selected ? '' : w.warehouse_code)}
                style={{ '--ag-i': idx }}
                title={`${w.warehouse_name} — ${fa1(val)} کارتن (${sharePct}٪)`}
                className={`ag-iso-column ag-stagger-item group min-w-0 w-full flex flex-col items-center justify-end gap-1.5 px-2 py-2.5 rounded-2xl border transition-colors cursor-pointer sr-focus-ring ${
                  selected
                    ? isDark
                      ? 'bg-violet-500/15 border-violet-400/45'
                      : 'bg-violet-50 border-violet-300'
                    : isDark
                    ? 'bg-white/[0.025] hover:bg-white/[0.06] border-white/[0.04] hover:border-white/12'
                    : 'bg-slate-50/80 hover:bg-slate-100/90 border-slate-200/60 hover:border-slate-300'
                }`}
              >
                <span
                  className={`text-[11px] font-extrabold tabular-nums px-1.5 py-0.5 rounded-md whitespace-nowrap max-w-full truncate ${
                    active
                      ? isDark
                        ? 'bg-violet-500/20 text-violet-300'
                        : 'bg-violet-100 text-violet-800'
                      : isDark
                      ? 'text-slate-200'
                      : 'text-slate-800'
                  }`}
                >
                  {fa1(val)}
                </span>

                <svg viewBox="0 0 64 144" className="w-14 h-36 overflow-visible shrink-0" aria-hidden="true">
                  {/* Subtle shared stage baseline */}
                  <line
                    x1="4"
                    y1="135"
                    x2="60"
                    y2="135"
                    stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)'}
                    strokeWidth="1"
                    strokeDasharray="2 2"
                  />
                  {/* Ground shadow */}
                  <ellipse
                    cx="32"
                    cy="134"
                    rx={active ? '23' : '20'}
                    ry="5.5"
                    fill={active ? palette.glow : isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.12)'}
                  />
                  {/* Left face */}
                  <polygon
                    points={`12,${topY + 9} 32,${topY + 18} 32,${baseY + 9} 12,${baseY}`}
                    fill={palette.left}
                  />
                  {/* Right shaded face */}
                  <polygon
                    points={`32,${topY + 18} 52,${topY + 9} 52,${baseY} 32,${baseY + 9}`}
                    fill={palette.right}
                  />
                  {/* Top isometric diamond cap */}
                  <polygon
                    points={`32,${topY} 52,${topY + 9} 32,${topY + 18} 12,${topY + 9}`}
                    fill={palette.top}
                    stroke="rgba(255,255,255,0.42)"
                    strokeWidth="0.9"
                  />
                </svg>

                <span
                  className={`text-[11px] font-bold w-full text-center truncate ${
                    selected
                      ? isDark
                        ? 'text-violet-300'
                        : 'text-violet-800'
                      : isDark
                      ? 'text-slate-200'
                      : 'text-slate-800'
                  }`}
                >
                  {w.warehouse_name}
                </span>
                <span className={`text-[10px] font-semibold tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {palette.tag} · {new Intl.NumberFormat('fa-IR').format(sharePct)}٪
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/**
 * HolographicCollectorCard — 3D Foil Collector Card for Visitor / Customer Club headers.
 */
export function HolographicCollectorCard({
  title,
  subtitle,
  code,
  tier,
  rank,
  points,
  badgeText = 'پرتفوی رسمی فروش',
  extraRight = null,
}) {
  const { isDark } = useAppearance()

  return (
    <SpatialTiltCard
      glare="emerald"
      maxTilt={3.5}
      className={`ag-holo-card sr-surface-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 border ${
        isDark
          ? 'border-emerald-500/25 shadow-[0_14px_40px_rgba(0,0,0,0.45)]'
          : 'border-emerald-200/80 shadow-[0_10px_30px_rgba(16,185,129,0.08)]'
      }`}
    >
      <div aria-hidden="true" className="ag-holo-foil" />
      <div className="absolute top-0 inset-x-6 h-[2px] bg-gradient-to-l from-teal-500/0 via-emerald-400/90 to-sky-400/70 pointer-events-none" />

      <div className="relative z-10 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4 ag-depth-layer-sm">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 via-teal-400 to-sky-400 text-white flex items-center justify-center shadow-md shadow-emerald-500/30 shrink-0">
            <Medal size={24} />
          </span>
          <div>
            <h1 className={`text-lg font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{title}</h1>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 ag-depth-layer-sm">
          {rank != null && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black tabular-nums border ${
                isDark
                  ? 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                  : 'bg-amber-50 text-amber-800 border-amber-300'
              }`}
            >
              <Crown size={13} />
              رتبه کل: {faDigits(rank)}
            </span>
          )}
          {points != null && (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold tabular-nums border ${
                isDark
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              <Award size={13} />
              {fa(points)} امتیاز
            </span>
          )}
          {extraRight}
          {tier && (
            <span
              className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                isDark
                  ? 'bg-violet-500/15 text-violet-300 border-violet-400/30'
                  : 'bg-violet-50 text-violet-800 border-violet-200'
              }`}
            >
              سطح {tier}
            </span>
          )}
          <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-teal-500/15 text-teal-400 border border-teal-500/25">
            {badgeText}
          </span>
        </div>
      </div>
    </SpatialTiltCard>
  )
}

/**
 * FloatingPodium — Top-3 floating podium for LadderLeaderboard.
 */
export function FloatingPodium({ rows = [], onSelect }) {
  const { isDark } = useAppearance()
  if (!Array.isArray(rows) || rows.length < 3) return null

  const sorted = [...rows]
    .sort((a, b) => {
      const ra = a.rank_national ?? 9999
      const rb = b.rank_national ?? 9999
      if (ra !== rb) return ra - rb
      const sa = Number(a.total || a.provisional_month?.score || 0)
      const sb = Number(b.total || b.provisional_month?.score || 0)
      return sb - sa
    })
    .slice(0, 3)

  // Podium order visually: 2nd (right in RTL), 1st (center), 3rd (left in RTL)
  const slots = [
    {
      row: sorted[1],
      place: 2,
      label: 'نفر دوم',
      accent: isDark
        ? 'border-slate-300/35 bg-slate-500/10 text-slate-200'
        : 'border-slate-300 bg-slate-50 text-slate-800',
      badge: isDark ? 'bg-slate-400/20 text-slate-200' : 'bg-slate-200 text-slate-800',
      height: 'sm:mt-4',
    },
    {
      row: sorted[0],
      place: 1,
      label: 'قهرمان اول',
      accent: isDark
        ? 'border-amber-400/45 bg-amber-500/12 text-amber-200 shadow-[0_12px_32px_rgba(245,158,11,0.16)]'
        : 'border-amber-300 bg-amber-50/90 text-amber-900 shadow-[0_10px_24px_rgba(245,158,11,0.12)]',
      badge: isDark ? 'bg-amber-500/25 text-amber-200' : 'bg-amber-200/80 text-amber-900',
      height: 'sm:-mt-2',
    },
    {
      row: sorted[2],
      place: 3,
      label: 'نفر سوم',
      accent: isDark
        ? 'border-orange-400/35 bg-orange-500/10 text-orange-200'
        : 'border-orange-300 bg-orange-50/80 text-orange-900',
      badge: isDark ? 'bg-orange-500/20 text-orange-200' : 'bg-orange-200/80 text-orange-900',
      height: 'sm:mt-6',
    },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4" aria-label="سکوی برترین‌های طرح">
      {slots.map(({ row, place, label, accent, badge, height }, idx) => {
        const hasTotal = Number(row.total ?? 0) > 0
        const hasProvisional = !hasTotal && row.provisional_month?.score != null
        const scoreVal = hasTotal ? Number(row.total ?? 0) : Number(row.provisional_month?.score ?? 0)
        return (
          <button
            key={row.code || place}
            type="button"
            onClick={() => onSelect?.(row.code)}
            style={{ '--ag-i': idx }}
            className={`ag-podium-slot ag-stagger-item text-right rounded-2xl border p-4 cursor-pointer flex flex-col justify-between gap-2 ${accent} ${height}`}
          >
            <div className="flex items-center justify-between gap-2 w-full">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black ${badge}`}>
                {place === 1 ? <Crown size={12} /> : <Medal size={12} />}
                {label}
              </span>
              <span className="text-xs font-bold opacity-80 truncate">{row.branch || '—'}</span>
            </div>
            <div className="w-full">
              <div className={`text-sm font-black truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {row.name || row.code}
              </div>
              <div className="flex items-center justify-between gap-2 mt-1.5 text-xs">
                <span className="opacity-80">
                  {hasProvisional ? 'امتیاز ماه جاری:' : 'جمع امتیاز:'}
                </span>
                <b className={`sr-num-inline text-sm font-extrabold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  {fa2(scoreVal)}
                </b>
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}

/**
 * SpatialCommandPalette — Floating Liquid Glass Ctrl+K / ⌘K Command Palette.
 * Lives strictly on Apple HIG's Functional Layer (sr-liquid-glass-heavy).
 */
export function SpatialCommandPalette({
  open,
  onClose,
  items = [],
  onNavigate,
  core,
  cores = {},
  onSwitchCore,
}) {
  const { isDark, setMode } = useAppearance()
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIdx(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open])

  const SHORTCUT_MAP = {
    overview: 'G+O',
    target: 'G+T',
    inventory: 'G+I',
    branch: 'G+B',
  }

  const actions = useMemo(() => {
    const q = query.trim().toLowerCase()
    const navActions = items.map((item) => ({
      id: `nav:${item.id}`,
      group: 'صفحات سامانه',
      label: item.label,
      icon: item.icon,
      shortcut: SHORTCUT_MAP[item.id] || null,
      run: () => onNavigate?.(item.id),
    }))

    const coreActions = Object.entries(cores)
      .filter(([k]) => k !== core)
      .map(([k, label]) => ({
        id: `core:${k}`,
        group: 'تغییر هسته فروش',
        label: `جابه‌جایی به هسته ${label}`,
        icon: Sparkles,
        run: () => onSwitchCore?.(k),
      }))

    const themeAction = setMode
      ? [
          {
            id: 'theme:toggle',
            group: 'نمایش و تم',
            label: isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک',
            icon: isDark ? Sun : Moon,
            run: () => setMode(isDark ? 'light' : 'dark'),
          },
        ]
      : []

    const all = [...navActions, ...coreActions, ...themeAction]
    if (!q) return all.slice(0, 12)
    return all.filter((a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)).slice(0, 12)
  }, [items, cores, core, query, isDark, onNavigate, onSwitchCore, setMode])

  useEffect(() => {
    setActiveIdx(0)
  }, [query])

  if (!open) return null

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose?.()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx((i) => (actions.length ? (i + 1) % actions.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx((i) => (actions.length ? (i - 1 + actions.length) % actions.length : 0))
    } else if (e.key === 'Enter' && actions[activeIdx]) {
      e.preventDefault()
      actions[activeIdx].run()
      onClose?.()
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="فرمان سریع سامانه"
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-black/45"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`sr-liquid-glass-heavy w-full max-w-xl rounded-3xl border overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.55)] ${
          isDark ? 'border-white/15 text-slate-100' : 'border-slate-200/90 text-slate-900'
        }`}
      >
        <div className={`flex items-center gap-3 px-4 py-3.5 border-b ${isDark ? 'border-white/10' : 'border-slate-200/80'}`}>
          <Search size={18} className="text-emerald-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="جستجوی سریع صفحات، هسته فروش یا تم… (Esc برای بستن)"
            className="flex-1 bg-transparent text-sm sr-focus-ring placeholder:text-slate-400"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن فرمان سریع"
            className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-slate-100 text-slate-500'
            }`}
          >
            <X size={15} />
          </button>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2 space-y-1">
          {actions.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">موردی با این عبارت پیدا نشد.</div>
          ) : (
            actions.map((act, idx) => {
              const Icon = act.icon
              const active = idx === activeIdx
              return (
                <button
                  key={act.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    act.run()
                    onClose?.()
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-right text-xs font-bold cursor-pointer transition-colors ${
                    active
                      ? isDark
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : isDark
                      ? 'text-slate-200 hover:bg-white/[0.06] border border-transparent'
                      : 'text-slate-700 hover:bg-slate-100/80 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {Icon && <Icon size={15} className={active ? 'text-emerald-400' : 'opacity-70'} />}
                    <span>{act.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {act.shortcut && (
                      <kbd
                        dir="ltr"
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold border ${
                          isDark
                            ? 'bg-white/[0.06] border-white/15 text-slate-300'
                            : 'bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        {act.shortcut}
                      </kbd>
                    )}
                    <span className={`text-[11px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {act.group}
                    </span>
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className={`flex items-center justify-between px-4 py-2 border-t text-[11px] ${
          isDark ? 'border-white/10 text-slate-400' : 'border-slate-200/80 text-slate-500'
        }`}>
          <span>↑↓ جابه‌جایی · Enter اجرا · Esc بستن</span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  )
}
