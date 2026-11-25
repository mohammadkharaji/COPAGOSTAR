import { useState } from 'react'
import { Award, Flame, Lock, Sparkles, TrendingUp, Zap } from 'lucide-react'
import { postJson, send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa, faDigits, monthLabel } from '../format'

export function VisitorScorecardV4({ yearMonth = '140508' }) {
  const { isDark } = useAppearance()
  const [ym, setYm] = useState(yearMonth)
  const sc = useApi('/club/visitor/v4/scorecard', { year_month: ym })
  if (!sc.data) return null

  const d = sc.data
  const nudges = (d.kpis ?? []).filter((k) => k.nudge)
  const card = isDark
    ? 'bg-[#0B100E]/75 backdrop-blur-2xl border-emerald-500/15 text-slate-100'
    : 'bg-white/90 backdrop-blur-xl border-slate-200/80 text-slate-900'
  const sub = isDark ? 'text-slate-400' : 'text-slate-500'

  return (
    <div className="space-y-5" dir="rtl">
      <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-4 ${card}`}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center">
              <Award size={20} />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-bold">کارنامه نردبانی و EGM — {monthLabel(ym)}</h2>
              <p className={`text-xs ${sub}`}>
                گرید: <b>{d.grade}</b> · امتیاز پایه: <b className="text-emerald-400">{fa(d.base_score)}</b>/۲۵
                {' · '}بونوس/کلاوبک: <b>{fa(d.egm_bonus_score)}</b>
                {' · '}فلش: <b>{fa(d.sprint_score)}</b>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              dir="ltr"
              value={ym}
              onChange={(e) => setYm(e.target.value)}
              className={`w-24 rounded-xl px-2.5 py-1.5 text-xs border ${isDark ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200'}`}
              aria-label="ماه کارنامه"
            />
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
              جمع کل: {fa(d.total_score)}
            </span>
          </div>
        </div>

        {/* 4-Level Ranking & Payout */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          {[
            ['رتبه کشوری', d.rank_national],
            ['رتبه در گرید', d.rank_grade],
            ['رتبه در شعبه', d.rank_branch],
            ['تیم سرپرست', d.rank_supervisor],
            ['جایزه برآوردی (ریال)', d.payout_rial ? fa(d.payout_rial) : '—'],
          ].map(([lbl, val]) => (
            <div key={lbl} className={`p-3 rounded-2xl border ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
              <div className={`text-[10px] ${sub}`}>{lbl}</div>
              <div className="text-sm font-black mt-0.5 tabular-nums">{typeof val === 'number' ? fa(val) : (val ?? '—')}</div>
            </div>
          ))}
        </div>

        {/* 6 KPIs Ladder Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(d.kpis ?? []).map((k) => {
            const pct = Math.min(100, Math.round((k.score / 25) * 100))
            return (
              <div key={k.key} className={`p-3.5 rounded-2xl border space-y-2 ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{k.label}</span>
                  <span className="text-xs font-extrabold text-emerald-400 tabular-nums">{fa(k.weighted)} / {fa(Number((25 * k.weight).toFixed(2)))}</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden bg-black/30">
                  <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" style={{ width: `${pct}%` }} />
                </div>
                <div className={`flex justify-between text-[11px] tabular-nums ${sub}`}>
                  <span>واقعی: {fa(Math.round(k.actual))}</span>
                  <span>هدف: {k.target != null ? fa(Math.round(k.target)) : '—'}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Next-Step Nudge Box */}
      {nudges.length > 0 && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 space-y-2 ${card}`}>
          <div className="flex items-center gap-2 text-amber-400 font-bold text-xs sm:text-sm">
            <TrendingUp size={16} /><span>چقدر تا پله بعدی؟ (Next-Step Nudge)</span>
          </div>
          {nudges.map((k) => (
            <p key={k.key} className="text-xs leading-relaxed">• {k.nudge.message}</p>
          ))}
        </div>
      )}

      {/* Active Flash Sprints & Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 space-y-2.5 ${card}`}>
          <div className="flex items-center gap-2 text-violet-400 font-bold text-xs sm:text-sm">
            <Zap size={16} /><span>مأموریت‌های فلش هفتگی</span>
          </div>
          {(d.flash_sprints ?? []).length === 0 ? (
            <p className={`text-xs ${sub}`}>مأموریت فلش فعالی تعریف نشده است.</p>
          ) : (
            d.flash_sprints.map((sp) => (
              <div key={sp.id} className={`p-3 rounded-xl border text-xs flex justify-between items-center ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                <div>
                  <div className="font-bold">{sp.title}</div>
                  <div className={`text-[11px] ${sub}`}>تا {faDigits(sp.end_key)}</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-violet-500/15 text-violet-400 font-bold">+{fa(sp.bonus_points)} امتیاز</span>
              </div>
            ))
          )}
        </div>

        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 space-y-2.5 ${card}`}>
          <div className="flex items-center gap-2 text-sky-400 font-bold text-xs sm:text-sm">
            <Sparkles size={16} /><span>دفتر کل امتیازات رفتاری (Ledger)</span>
          </div>
          {(d.ledger ?? []).length === 0 ? (
            <p className={`text-xs ${sub}`}>تراکنشی در این ماه ثبت نشده است.</p>
          ) : (
            d.ledger.map((l) => (
              <div key={l.id} className={`p-2.5 rounded-xl border text-xs flex justify-between items-center ${isDark ? 'bg-white/[0.02] border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                <span>{l.description}</span>
                <span className={`font-bold tabular-nums ${l.points_delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {l.points_delta >= 0 ? '+' : ''}{fa(l.points_delta)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export function AdminLeaderboardV4({ core = 'kg' }) {
  const { isDark } = useAppearance()
  const [ym, setYm] = useState('140508')
  const [grade, setGrade] = useState('')
  const [msg, setMsg] = useState('')
  const [tick, setTick] = useState(0)
  const board = useApi('/club/visitor/v4/leaderboard', { year_month: ym, core, ...(grade ? { grade } : {}), v: tick })
  const rows = board.data?.rows ?? []
  const card = isDark
    ? 'bg-[#0B100E]/75 backdrop-blur-2xl border-emerald-500/15 text-slate-100'
    : 'bg-white/90 backdrop-blur-xl border-slate-200/80 text-slate-900'

  const freeze = async () => {
    if (!board.data?.plan?.id) return
    setMsg('')
    try {
      const r = await postJson('/admin/club/visitor/v4/snapshots/freeze', { plan_id: board.data.plan.id, year_month: ym })
      setMsg(`ماه ${ym} قفل شد (${fa(r.frozen_count)} رکورد).`)
      setTick((n) => n + 1)
    } catch (e) {
      setMsg(e.message || 'خطا در قفل ماه')
    }
  }

  return (
    <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-4 ${card}`} dir="rtl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Flame size={18} className="text-emerald-400" />
          <h3 className="text-sm sm:text-base font-bold">لیدربورد ۴گانه Scorecard + EGM v4</h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <input dir="ltr" value={ym} onChange={(e) => setYm(e.target.value)} className={`w-24 rounded-xl px-2.5 py-1.5 text-xs border ${isDark ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200'}`} />
          <select value={grade} onChange={(e) => setGrade(e.target.value)} className={`rounded-xl px-2.5 py-1.5 text-xs border ${isDark ? 'bg-[#0F1412] border-white/10' : 'bg-white border-slate-200'}`}>
            <option value="">همه گریدها</option>
            <option value="A">A</option><option value="B">B</option><option value="C">C</option>
            <option value="هورکا">هورکا</option><option value="عمده">عمده</option>
          </select>
          <button type="button" onClick={freeze} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white cursor-pointer">
            <Lock size={13} /><span>قفل اسنپ‌شات ماه</span>
          </button>
          {msg && <span className="text-xs text-emerald-400 font-semibold">{msg}</span>}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-slate-400">طرح فعال v4 یا داده‌ای برای این ماه یافت نشد.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="py-2 px-2">کشوری</th><th className="py-2 px-2">گرید</th><th className="py-2 px-2">شعبه</th>
                <th className="py-2 px-2">سرپرست</th><th className="py-2 px-2">نام</th><th className="py-2 px-2">پایه</th>
                <th className="py-2 px-2">EGM</th><th className="py-2 px-2">فلش</th><th className="py-2 px-2">کل</th><th className="py-2 px-2">جایزه (ریال)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-b border-white/5">
                  <td className="py-2 px-2 font-bold">{fa(r.rank_national ?? '—')}</td>
                  <td className="py-2 px-2">{r.grade} ({fa(r.rank_grade ?? '—')})</td>
                  <td className="py-2 px-2">{r.branch} ({fa(r.rank_branch ?? '—')})</td>
                  <td className="py-2 px-2">{fa(r.rank_supervisor ?? '—')}</td>
                  <td className="py-2 px-2 font-bold">{r.name}</td>
                  <td className="py-2 px-2 tabular-nums">{fa(r.base_score)}</td>
                  <td className="py-2 px-2 tabular-nums">{fa(r.egm_bonus_score)}</td>
                  <td className="py-2 px-2 tabular-nums">{fa(r.sprint_score)}</td>
                  <td className="py-2 px-2 font-extrabold text-emerald-400 tabular-nums">{fa(r.total_score)}</td>
                  <td className="py-2 px-2 tabular-nums">{r.payout_rial ? fa(r.payout_rial) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
