import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bell, CheckCheck, Database, PackageMinus, Pin, Target, X } from 'lucide-react'
import { get } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { dispatchPinTicket } from '../components/dispatchPinTicket'

const ALLOWED_BELL_PAGES = ['overview', 'target', 'inventory', 'branch', 'supervisor']
const POLL_MS = 60000

function storageKey(user) {
  return `sr_notifs_read_v1_${user || 'anon'}`
}

function loadReadIds(user) {
  try {
    const raw = localStorage.getItem(storageKey(user))
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set()
  } catch {
    return new Set()
  }
}

function saveReadIds(user, set) {
  try {
    const arr = Array.from(set).slice(-200)
    localStorage.setItem(storageKey(user), JSON.stringify(arr))
  } catch {
    // ignore storage limits
  }
}

function iconForKind(kind) {
  if (kind === 'target_milestone') return Target
  if (kind === 'inventory_low') return PackageMinus
  return Database
}

export default function NotificationBell({
  core = 'kg',
  user = '',
  allowedPages = null,
  isAdmin = false,
  onNavigate,
}) {
  const { isDark } = useAppearance()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [readIds, setReadIds] = useState(() => loadReadIds(user))
  const boxRef = useRef(null)

  const canSee = useMemo(
    () => Boolean(isAdmin || !allowedPages || allowedPages.some((p) => ALLOWED_BELL_PAGES.includes(p))),
    [isAdmin, allowedPages],
  )

  useEffect(() => {
    setReadIds(loadReadIds(user))
  }, [user])

  const fetchMilestones = useCallback(async () => {
    if (!canSee) return
    try {
      const res = await get('/notifications/milestones', { core })
      if (Array.isArray(res?.items)) setItems(res.items)
    } catch {
      // Quietly ignore transient network or mock absences
    }
  }, [canSee, core])

  useEffect(() => {
    if (!canSee) return undefined
    let active = true
    ;(async () => {
      if (active) await fetchMilestones()
    })()
    const timer = setInterval(() => {
      if (active && (typeof document === 'undefined' || document.visibilityState === 'visible')) {
        fetchMilestones()
      }
    }, POLL_MS)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [canSee, fetchMilestones])

  useEffect(() => {
    if (!open) return undefined
    const onOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open])

  if (!canSee) return null

  const unreadCount = items.reduce((acc, it) => (readIds.has(String(it.id)) ? acc : acc + 1), 0)

  const markRead = (id) => {
    setReadIds((prev) => {
      if (prev.has(String(id))) return prev
      const next = new Set(prev)
      next.add(String(id))
      saveReadIds(user, next)
      return next
    })
  }

  const markAllRead = () => {
    const next = new Set(readIds)
    items.forEach((it) => next.add(String(it.id)))
    saveReadIds(user, next)
    setReadIds(next)
  }

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="اعلان‌های نبض فروش"
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`sr-focus-ring sr-pressable relative inline-flex items-center justify-center w-9 h-9 rounded-full border cursor-pointer transition-colors ${
          open
            ? 'bg-emerald-700 text-white border-emerald-700'
            : isDark
            ? 'bg-white/[0.06] hover:bg-white/12 border-white/12 text-slate-200'
            : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-700'
        }`}
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-notif-badge
            className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums shadow-sm"
          >
            {fa(unreadCount)}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="نبض فروش و موجودی"
          style={{ transformOrigin: 'top left' }}
          className="sr-liquid-glass-heavy sr-popover-enter absolute -left-11 sm:left-0 top-full mt-2 z-50 w-[min(21rem,calc(100vw-1.5rem))] sm:w-96 rounded-2xl border overflow-hidden shadow-2xl text-right"
        >
          <div className={`flex items-center justify-between gap-2 px-4 py-3 border-b ${
            isDark ? 'border-white/10' : 'border-slate-200/80'
          }`}>
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold">نبض فروش و موجودی</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-700/15 text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {fa(unreadCount)} جدید
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {items.length > 0 && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className={`sr-focus-ring inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    isDark ? 'text-emerald-300 hover:bg-white/10' : 'text-emerald-700 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>همه خوانده شد</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن اعلان‌ها"
                className={`sr-focus-ring w-7 h-7 rounded-lg inline-flex items-center justify-center ${
                  isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-600'
                }`}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto p-2 space-y-1.5">
            {items.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--sr-text-secondary)]">
                اعلان جدیدی در نبض فروش ثبت نشده است.
              </div>
            ) : (
              items.map((item) => {
                const Icon = iconForKind(item.kind)
                const isRead = readIds.has(String(item.id))
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      isRead
                        ? isDark
                          ? 'bg-white/[0.02] border-white/[0.06] opacity-75'
                          : 'bg-white/60 border-slate-200/60 opacity-80'
                        : isDark
                        ? 'bg-emerald-500/[0.08] border-emerald-500/25'
                        : 'bg-emerald-50/70 border-emerald-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          markRead(item.id)
                          setOpen(false)
                          if (item.target_page) onNavigate?.(item.target_page)
                        }}
                        className="sr-focus-ring text-right flex-1 min-w-0 flex items-start gap-2 rounded-lg cursor-pointer"
                      >
                        <Icon className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold leading-snug">{item.title}</div>
                          {item.detail && (
                            <div className="text-[11px] text-[var(--sr-text-secondary)] mt-0.5 tabular-nums">
                              {item.detail}
                            </div>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          markRead(item.id)
                          setOpen(false)
                          dispatchPinTicket({
                            subject: `پیگیری اعلان: ${item.title}`.slice(0, 120),
                            body: `${item.title}\n${item.detail || ''}`.trim(),
                            contextLabel: 'مرکز اعلان‌های نبض فروش',
                          })
                        }}
                        title="ثبت پیگیری"
                        className={`sr-focus-ring shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          isDark
                            ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Pin className="w-3 h-3" aria-hidden="true" />
                        <span>ثبت پیگیری</span>
                      </button>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
