import { useAppearance } from '../AppearanceContext'
import { fa, faDigits, monthLabel } from '../format'
import { Table } from '../ui'
import { FloatingPodium } from '../components/AntigravityPrimitives'

// The leaderboard the ladder plan returns: one row per visitor, one column per month of the plan.
export default function LadderLeaderboard({ data, onSelect }) {
  const { isDark } = useAppearance()
  const months = data?.months ?? []
  const rows = (data?.rows ?? []).map((r) => ({ ...r, _key: r.code }))
  const primaryText = isDark ? 'text-slate-100' : 'text-[#1D1D1F]'

  const columns = [
    { label: 'رتبه', render: (r) => <span className={`font-bold ${primaryText}`}>{r.rank_national != null ? fa(r.rank_national) : '—'}</span>, value: (r) => r.rank_national ?? 0 },
    { label: 'رتبه سرپرستی', render: (r) => <span className="tabular-nums">{r.rank_supervisor != null ? fa(r.rank_supervisor) : '—'}</span>, value: (r) => r.rank_supervisor ?? 0 },
    { label: 'درجه', render: (r) => <b className={`font-bold ${primaryText}`}>{r.grade ?? '—'}</b>, value: (r) => r.grade ?? '' },
    { label: 'نام', render: (r) => r.name, value: (r) => r.name },
    { label: 'شعبه', render: (r) => r.branch ?? '—', value: (r) => r.branch ?? '' },
    ...months.map((m) => ({
      label: m.completed ? monthLabel(m.month) : `${monthLabel(m.month)} (در جریان)`,
      render: (r) => {
        const val = m.completed ? (r.months?.[m.month] ?? 0) : (r.provisional_month?.month === m.month ? r.provisional_month.score : null)
        if (val == null) return '—'
        return <span className="tabular-nums">{fa(Number(val.toFixed(2)))}</span>
      },
      value: (r) => m.completed ? (r.months?.[m.month] ?? 0) : (r.provisional_month?.month === m.month ? r.provisional_month.score : 0),
    })),
    { label: 'جمع', render: (r) => <span className={`tabular-nums font-extrabold ${isDark ? 'text-sky-400' : 'text-[#0071E3]'}`}>{fa(Number((r.total ?? 0).toFixed(2)))}</span>, value: (r) => r.total ?? 0 },
    { label: 'میانگین', render: (r) => <span className="tabular-nums">{fa(Number((r.average ?? 0).toFixed(2)))}</span>, value: (r) => r.average ?? 0 },
    { label: 'ماه‌ها', render: (r) => faDigits(r.tenure ?? 0), value: (r) => r.tenure ?? 0 },
    { label: 'جایزه برآوردی (ریال)', render: (r) => (r.prize ? fa(r.prize) : '—'), value: (r) => r.prize ?? 0 },
  ]

  return (
    <div>
      <FloatingPodium rows={rows} onSelect={onSelect} />
      <Table name="جدول رتبه‌بندی نردبان" rows={rows} columns={columns} onRow={onSelect ? (r) => onSelect(r.code) : undefined} />
    </div>
  )
}
