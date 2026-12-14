import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAppearance } from '../AppearanceContext'
import { fa, faDigits, monthLabel } from '../format'

export const CLUBS = {
  b2b: { title: 'Customer Club', codeLabel: 'کد مشتری' },
  visitor: { title: 'Sales Power Club', codeLabel: 'کد ویزیتور' },
}
export const TIER_TONE = { 'پله ۱': '#b45309', 'پله ۲': '#64748b', 'پله ۳': '#ca8a04', 'پله ۴': '#6d28d9' }

export function Progress({ value, label, subtitle }) {
  const { isDark } = useAppearance()
  const pctv = Math.min(100, Math.max(0, Math.round((value ?? 0) * 100)))
  return (
    <div className="space-y-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctv} aria-label={label}>
      <div className={`flex justify-between items-center text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
        <span>{label}</span>
        <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{faDigits(pctv)}٪</span>
      </div>
      <div className={`h-2.5 rounded-full overflow-hidden p-0.5 border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-100 border-slate-200'}`}>
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-400 transition-colors duration-700 shadow-xs"
          style={{ width: `${pctv}%` }}
        />
      </div>
      {subtitle && (
        <div className={`text-xs font-medium text-left ${isDark ? 'text-slate-400' : 'text-slate-500'}`} dir="rtl">
          {subtitle}
        </div>
      )}
    </div>
  )
}

export function TierBadge({ tier }) {
  if (!tier?.level) return null
  const tone = TIER_TONE[tier.level] ?? '#64748b'
  return (
    <span
      className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tracking-tight shadow-sm"
      style={{ background: `${tone}15`, color: tone, border: `1px solid ${tone}35` }}
    >
      {tier.level}
    </span>
  )
}

export function PointsChart({ history, name }) {
  const data = (history ?? []).map((h) => ({ ...h, label: monthLabel(h.month) }))
  if (!data.length) return <div className="text-center py-10 text-xs text-[#86868B]">داده‌ای برای نمایش نیست.</div>
  return (
    <div className="h-72 w-full mt-2" dir="ltr" role="img" aria-label={name}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="appleClubBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#E5E5EA" strokeDasharray="3 3" />
          <XAxis dataKey="label" reversed tickLine={false} axisLine={false} tick={{ fill: '#86868B', fontSize: 12 }} />
          <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={50} tick={{ fill: '#86868B', fontSize: 12 }} />
          <Tooltip formatter={(v) => [fa(v), 'امتیاز']} />
          <Bar dataKey="points" name="امتیاز" fill="url(#appleClubBar)" radius={[8, 8, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] ?? 0), 0)
