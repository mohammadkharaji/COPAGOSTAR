import { useEffect, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { faDigits } from '../format'

const MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
]
const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']

function isJalaliLeap(jy) {
  const epbase = jy - (jy >= 0 ? 474 : 473)
  const epyear = 474 + (epbase % 2820)
  return (((epyear + 38) * 682) % 2816) < 682
}

function daysInMonth(jy, jm) {
  if (jm <= 6) return 31
  if (jm <= 11) return 30
  return isJalaliLeap(jy) ? 30 : 29
}

// Jalali (jy, jm, jd) -> Saturday=0 .. Friday=6
function jalaliWeekday(jy, jm, jd) {
  const epbase = jy - (jy >= 0 ? 474 : 473)
  const epyear = 474 + (epbase % 2820)
  const mdays = jm <= 7 ? (jm - 1) * 31 : (jm - 1) * 30 + 6
  const jdn = jd + mdays + Math.floor((epyear * 682 - 110) / 2816) + (epyear - 1) * 365 + Math.floor(epbase / 2820) * 1029983 + 1948320
  // JDN 0 = Monday -> Saturday is (jdn + 2) % 7
  return (jdn + 2) % 7
}

function parseKey(val, fallbackYear = 1405, fallbackMonth = 7) {
  const digits = String(val || '').replace(/\D/g, '')
  if (digits.length === 8) {
    const y = Number(digits.slice(0, 4))
    const m = Number(digits.slice(4, 6))
    const d = Number(digits.slice(6, 8))
    if (y >= 1390 && y <= 1450 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)) {
      return { y, m, d }
    }
  }
  return { y: fallbackYear, m: fallbackMonth, d: null }
}

const fmtKey = (y, m, d) => `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`

export default function JalaliDatePicker({ value, onChange, placeholder = '14050701', required = false, defaultMonth = 7 }) {
  const { isDark } = useAppearance()
  const parsed = parseKey(value, 1405, defaultMonth)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState({ y: parsed.y, m: parsed.m })
  const boxRef = useRef(null)

  useEffect(() => {
    const p = parseKey(value, view.y, view.m)
    if (p.d != null) setView({ y: p.y, m: p.m })
  }, [value])

  useEffect(() => {
    if (!open) return
    const onDoc = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const totalDays = daysInMonth(view.y, view.m)
  const startOffset = jalaliWeekday(view.y, view.m, 1)
  const cells = []
  for (let i = 0; i < startOffset; i++) cells.push(null)
  for (let d = 1; d <= totalDays; d++) cells.push(d)

  const prevMonth = () => setView((v) => (v.m === 1 ? { y: v.y - 1, m: 12 } : { y: v.y, m: v.m - 1 }))
  const nextMonth = () => setView((v) => (v.m === 12 ? { y: v.y + 1, m: 1 } : { y: v.y, m: v.m + 1 }))
  const pick = (d) => {
    onChange(fmtKey(view.y, view.m, d))
    setOpen(false)
  }

  return (
    <div className="relative" ref={boxRef}>
      <div className="relative">
        <input
          className="glass-input w-full rounded-2xl pl-8 pr-3 py-2 text-xs tabular-nums cursor-pointer"
          dir="ltr"
          placeholder={placeholder}
          value={value}
          required={required}
          inputMode="numeric"
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((o) => !o)}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[#0A84FF] transition-colors cursor-pointer"
          aria-label="باز کردن تقویم شمسی"
        >
          <Calendar size={14} />
        </button>
      </div>

      {open && (
        <div
          className="glass-elevated absolute z-50 mt-1.5 w-64 rounded-2xl p-3 right-0"
          dir="rtl"
        >
          <div className="flex items-center justify-between mb-2.5">
            <button type="button" onClick={prevMonth} className="p-1 rounded-lg hover:bg-[#0A84FF]/15 text-[var(--text-primary)] cursor-pointer transition-colors" aria-label="ماه قبل">
              <ChevronRight size={15} />
            </button>
            <span className="text-xs font-bold text-[var(--text-primary)]">{MONTHS[view.m - 1]} {faDigits(view.y)}</span>
            <button type="button" onClick={nextMonth} className="p-1 rounded-lg hover:bg-[#0A84FF]/15 text-[var(--text-primary)] cursor-pointer transition-colors" aria-label="ماه بعد">
              <ChevronLeft size={15} />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[var(--text-muted)] mb-1">
            {WEEKDAYS.map((w) => <span key={w}>{w}</span>)}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {cells.map((d, idx) => {
              if (d == null) return <span key={`e${idx}`} />
              const selected = parsed.y === view.y && parsed.m === view.m && parsed.d === d
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => pick(d)}
                  className={`h-7 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#0A84FF] text-white font-bold shadow-[0_4px_12px_rgba(10,132,255,0.3)]'
                      : isDark
                      ? 'hover:bg-[#0A84FF]/20 text-slate-200'
                      : 'hover:bg-[#0A84FF]/10 text-slate-800'
                  }`}
                >
                  {faDigits(d)}
                </button>
              )
            })}
          </div>

          <div className={`flex items-center justify-between gap-2 mt-2.5 pt-2 border-t text-[11px] ${isDark ? 'border-white/10' : 'border-slate-200/60'}`}>
            <button type="button" onClick={() => pick(1)} className="px-2.5 py-1 rounded-full bg-[#0A84FF]/15 text-[#0A84FF] font-semibold cursor-pointer hover:bg-[#0A84FF]/20 transition-colors">
              اول ماه
            </button>
            <button type="button" onClick={() => pick(totalDays)} className="px-2.5 py-1 rounded-full bg-[#0A84FF]/15 text-[#0A84FF] font-semibold cursor-pointer tabular-nums hover:bg-[#0A84FF]/20 transition-colors">
              آخر ماه ({faDigits(totalDays)})
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
