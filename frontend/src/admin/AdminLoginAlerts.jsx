import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  BellOff,
  CheckCheck,
  Monitor,
  Settings,
  ShieldAlert,
  Smartphone,
  Users,
  X,
} from 'lucide-react'
import { get } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { when } from './AdminActivityTabs'

const POLL_MS = 12000
const TOAST_TTL_MS = 7000
const MAX_EVENTS = 50
const MAX_TOASTS = 3
const BROWSER_NOTIF_KEY = 'sr_admin_browser_notif'

const REASON_LABELS = {
  admin_login: 'ورود ادمین / سطح بالا',
  new_device: 'دستگاه جدید',
  new_ip: 'IP جدید',
  login_blocked: 'ورود مسدودشده',
  login_locked: 'قفل‌شدن حساب',
  passkey_otp_request: 'درخواست OTP اضطراری',
}

const ACTION_LABELS = {
  login: 'ورود کاربر',
  'login.blocked': 'تلاش ورود مسدودشده',
  'login.locked': 'قفل حساب (تلاش ناموفق)',
  'passkey.otp.request': 'درخواست OTP / تأیید اضطراری',
}

const SEV_STYLE = {
  high: {
    dot: 'bg-rose-500',
    badge: 'bg-rose-500 text-white',
    pillDark: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    pillLight: 'bg-rose-50 text-rose-700 border-rose-200',
    borderDark: 'border-rose-500/35',
    borderLight: 'border-rose-300',
  },
  warn: {
    dot: 'bg-amber-500',
    badge: 'bg-amber-500 text-slate-950',
    pillDark: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    pillLight: 'bg-amber-50 text-amber-800 border-amber-200',
    borderDark: 'border-amber-500/35',
    borderLight: 'border-amber-300',
  },
  info: {
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-600 text-white',
    pillDark: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    pillLight: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    borderDark: 'border-emerald-500/25',
    borderLight: 'border-emerald-200',
  },
}

const styleOf = (sev) => SEV_STYLE[sev] || SEV_STYLE.info

function isMobileDeviceLabel(device) {
  return ['اندروید', 'آیفون', 'آیپد', 'تبلت'].includes(device)
}

function readBrowserPref() {
  try {
    return window.localStorage.getItem(BROWSER_NOTIF_KEY) === '1'
  } catch {
    return false
  }
}

function writeBrowserPref(enabled) {
  try {
    window.localStorage.setItem(BROWSER_NOTIF_KEY, enabled ? '1' : '0')
  } catch {
    // ignore storage errors
  }
}

export default function AdminLoginAlerts({ currentUser = '', onNavigate, isAdmin = false }) {
  const { isDark } = useAppearance()
  const [open, setOpen] = useState(false)
  const [events, setEvents] = useState([])
  const [unreadIds, setUnreadIds] = useState([])
  const [toasts, setToasts] = useState([])
  const [cfg, setCfg] = useState({ in_app_enabled: true, in_app_mode: 'all', ignore_self_admin_in_app: false })
  const [tabVisible, setTabVisible] = useState(() => (typeof document === 'undefined' ? true : !document.hidden))
  const [browserNotif, setBrowserNotif] = useState(() => readBrowserPref())
  const [notifPerm, setNotifPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'))

  const boxRef = useRef(null)
  const lastSeenIdRef = useRef(0)
  const initializedRef = useRef(false)
  const pausedToastIdsRef = useRef(new Set())
  const timersRef = useRef(new Map())

  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false)
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open])

  const dismissToast = (id) => {
    const t = timersRef.current.get(id)
    if (t) {
      clearTimeout(t)
      timersRef.current.delete(id)
    }
    pausedToastIdsRef.current.delete(id)
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }

  const scheduleToastDismiss = (id) => {
    const existing = timersRef.current.get(id)
    if (existing) clearTimeout(existing)
    const timer = setTimeout(() => {
      if (!pausedToastIdsRef.current.has(id)) {
        dismissToast(id)
      }
    }, TOAST_TTL_MS)
    timersRef.current.set(id, timer)
  }

  useEffect(() => () => {
    for (const timer of timersRef.current.values()) clearTimeout(timer)
    timersRef.current.clear()
  }, [])

  useEffect(() => {
    if (!isAdmin) return undefined
    let active = true

    const poll = async () => {
      try {
        const isInitial = !initializedRef.current
        const res = await get('/admin/login-alerts', {
          since_id: isInitial ? 0 : lastSeenIdRef.current,
          limit: isInitial ? 25 : 20,
        })
        if (!active || !res) return

        const nextCfg = res.config || { in_app_enabled: true, in_app_mode: 'all', ignore_self_admin_in_app: false }
        setCfg(nextCfg)

        const incoming = Array.isArray(res.events) ? res.events : []
        if (typeof res.latest_id === 'number' && res.latest_id > lastSeenIdRef.current) {
          lastSeenIdRef.current = res.latest_id
        }

        const filtered = incoming.filter((ev) => {
          if (nextCfg.in_app_mode === 'sensitive' && !(ev.reasons && ev.reasons.length > 0)) return false
          if (nextCfg.ignore_self_admin_in_app && ev.actor === currentUser) return false
          return true
        })

        if (isInitial) {
          initializedRef.current = true
          setEvents(filtered.slice(0, MAX_EVENTS))
          return
        }

        if (!nextCfg.in_app_enabled || filtered.length === 0) return

        setEvents((prev) => {
          const seen = new Set(prev.map((e) => e.id))
          const fresh = filtered.filter((e) => !seen.has(e.id))
          if (!fresh.length) return prev
          return [...fresh, ...prev].slice(0, MAX_EVENTS)
        })

        setUnreadIds((prev) => {
          const next = new Set(prev)
          for (const ev of filtered) next.add(ev.id)
          return Array.from(next)
        })

        setToasts((prev) => {
          const seen = new Set(prev.map((t) => t.id))
          const fresh = filtered.filter((e) => !seen.has(e.id))
          if (!fresh.length) return prev
          for (const ev of fresh) scheduleToastDismiss(ev.id)
          return [...fresh, ...prev].slice(0, MAX_TOASTS)
        })

        if (
          browserNotif &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          for (const ev of filtered.slice(0, 3)) {
            const title = `${ACTION_LABELS[ev.action] || 'رویداد ورود'}: ${ev.actor}`
            const bodyParts = [ev.device || 'نامشخص', ev.ip || '—']
            if (ev.reasons?.length) {
              bodyParts.push(ev.reasons.map((r) => REASON_LABELS[r] || r).join('، '))
            }
            try {
              new Notification(title, {
                body: bodyParts.join(' · '),
                tag: `sr-login-${ev.id}`,
              })
            } catch {
              // ignore browser notification runtime errors
            }
          }
        }
      } catch {
        // silent background poll failure
      }
    }

    poll()
    if (!tabVisible) return () => { active = false }
    const timer = setInterval(poll, POLL_MS)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [isAdmin, tabVisible, currentUser, browserNotif])

  if (!isAdmin) return null

  const toggleBrowserNotif = async () => {
    if (typeof Notification === 'undefined') return
    if (browserNotif) {
      setBrowserNotif(false)
      writeBrowserPref(false)
      return
    }
    let perm = Notification.permission
    if (perm === 'default') {
      perm = await Notification.requestPermission()
      setNotifPerm(perm)
    }
    if (perm === 'granted') {
      setBrowserNotif(true)
      writeBrowserPref(true)
    } else {
      setNotifPerm(perm)
      setBrowserNotif(false)
      writeBrowserPref(false)
    }
  }

  const unreadSet = new Set(unreadIds)
  const unreadEvents = events.filter((e) => unreadSet.has(e.id))
  const hasHighUnread = unreadEvents.some((e) => e.severity === 'high')
  const hasWarnUnread = unreadEvents.some((e) => e.severity === 'warn')
  const badgeColor = hasHighUnread
    ? 'bg-rose-500 text-white'
    : hasWarnUnread
    ? 'bg-amber-500 text-slate-950'
    : 'bg-emerald-600 text-white'

  const surfaceCls = 'sr-liquid-glass-heavy'

  const goAdminTab = (subTab) => {
    setOpen(false)
    if (onNavigate) onNavigate('admin', subTab)
  }

  return (
    <>
      <div ref={boxRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v)
          }}
          aria-label="اعلان‌های ورود کاربران"
          aria-expanded={open}
          title="اعلان‌های ورود و امنیت"
          className={`sr-focus-ring sr-pressable relative w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${surfaceCls} ${
            unreadIds.length > 0
              ? isDark
                ? 'text-amber-300'
                : 'text-amber-700'
              : isDark
              ? 'text-slate-300 hover:text-white'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldAlert size={17} aria-hidden="true" />
          {unreadIds.length > 0 && (
            <span
              className={`absolute -top-1 -left-1 min-w-[20px] h-5 px-1 rounded-full text-[11px] font-extrabold flex items-center justify-center shadow-sm ${badgeColor}`}
            >
              {fa(unreadIds.length > 99 ? 99 : unreadIds.length)}
            </span>
          )}
        </button>

        {open && (
          <div
            style={{ transformOrigin: 'top left' }}
            className={`sr-popover-enter absolute left-0 mt-2 w-[min(21rem,calc(100vw-1.5rem))] sm:w-96 rounded-3xl overflow-hidden z-50 shadow-[0_24px_70px_rgba(0,0,0,0.45)] ${surfaceCls}`}
            dir="rtl"
          >
              {/* Popover Header */}
              <div className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${isDark ? 'border-white/10' : 'border-black/[0.06]'}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldAlert size={16} className="text-emerald-500 shrink-0" />
                  <span className="text-xs font-extrabold truncate">اعلان‌های ورود کاربران</span>
                  {unreadIds.length > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${badgeColor}`}>
                      {fa(unreadIds.length)} جدید
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {notifPerm !== 'unsupported' && (
                    <button
                      type="button"
                      onClick={toggleBrowserNotif}
                      title={
                        notifPerm === 'denied'
                          ? 'دسترسی نوتیفیکیشن مرورگر مسدود شده است'
                          : browserNotif
                          ? 'غیرفعال‌کردن اعلان مرورگر'
                          : 'فعال‌کردن اعلان مرورگر'
                      }
                      className={`p-1.5 rounded-xl text-xs transition-colors cursor-pointer ${
                        browserNotif && notifPerm === 'granted'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : isDark
                          ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                          : 'text-slate-500 hover:bg-black/[0.05]'
                      }`}
                    >
                      {browserNotif && notifPerm === 'granted' ? <Bell size={14} /> : <BellOff size={14} />}
                    </button>
                  )}
                  {unreadIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setUnreadIds([])}
                      title="علامت‌گذاری همه به‌عنوان خوانده‌شده"
                      className={`flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-semibold cursor-pointer ${
                        isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-black/[0.05]'
                      }`}
                    >
                      <CheckCheck size={13} />
                      <span>خواندن همه</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Event List */}
              <div className="max-h-80 overflow-y-auto divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {!cfg.in_app_enabled && (
                  <div className="px-4 py-3 text-xs text-amber-700 dark:text-amber-400 font-semibold">
                    اعلان لحظه‌ای داخل داشبورد در تنظیمات غیرفعال است.
                  </div>
                )}
                {events.length === 0 ? (
                  <div className={`px-4 py-8 text-center text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                    رویداد ورودی برای نمایش وجود ندارد.
                  </div>
                ) : (
                  events.map((ev) => {
                    const sty = styleOf(ev.severity)
                    const isUnread = unreadSet.has(ev.id)
                    const DevIcon = isMobileDeviceLabel(ev.device) ? Smartphone : Monitor
                    return (
                      <div
                        key={ev.id}
                        className={`px-4 py-3 transition-colors ${
                          isUnread
                            ? isDark
                              ? 'bg-emerald-500/[0.06]'
                              : 'bg-emerald-50/70'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${sty.dot}`} />
                            <span className="text-xs font-extrabold truncate">{ev.actor}</span>
                            {ev.role && (
                              <span className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                ({ev.role})
                              </span>
                            )}
                          </div>
                          <span className={`text-[10px] shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {when(ev.ts)}
                          </span>
                        </div>

                        <div className={`mt-1.5 flex items-center flex-wrap gap-2 text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          <span className="inline-flex items-center gap-1">
                            <DevIcon size={12} />
                            {ev.device || 'نامشخص'}
                          </span>
                          <span className="font-mono opacity-80" dir="ltr">
                            {ev.ip || '—'}
                          </span>
                          <span className="opacity-75">· {ACTION_LABELS[ev.action] || ev.action}</span>
                        </div>

                        {ev.reasons?.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {ev.reasons.map((r) => (
                              <span
                                key={r}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  isDark ? sty.pillDark : sty.pillLight
                                }`}
                              >
                                {REASON_LABELS[r] || r}
                              </span>
                            ))}
                          </div>
                        )}
                        {ev.action === 'passkey.otp.request' && (
                          <div className="mt-2">
                            <button
                              type="button"
                              onClick={() => goAdminTab('passkey_otp')}
                              className="sr-focus-ring px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-500 text-white transition-colors cursor-pointer"
                            >
                              بررسی و صدور OTP / تأیید ورود
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>

              {/* Footer Actions */}
              <div className={`px-3 py-2.5 border-t flex items-center justify-between gap-2 ${isDark ? 'border-white/10 bg-white/[0.02]' : 'border-black/[0.06] bg-slate-50/70'}`}>
                <button
                  type="button"
                  onClick={() => goAdminTab('online')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                    isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-white hover:bg-slate-100 text-slate-800 border border-black/[0.06]'
                  }`}
                >
                  <Users size={13} />
                  <span>نشست‌های آنلاین</span>
                </button>
                <button
                  type="button"
                  onClick={() => goAdminTab('alerts')}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
                >
                  <Settings size={13} />
                  <span>تنظیمات اعلان و ایمیل</span>
                </button>
              </div>
            </div>
          )}
      </div>

      {/* Floating Global Toast Stack */}
      <div
        className="fixed bottom-20 lg:bottom-5 left-4 z-50 w-80 sm:w-96 space-y-2 pointer-events-none"
        dir="rtl"
        aria-live="polite"
      >
        {toasts.map((ev) => {
          const sty = styleOf(ev.severity)
          const DevIcon = isMobileDeviceLabel(ev.device) ? Smartphone : Monitor
          return (
            <div
              key={ev.id}
              onMouseEnter={() => pausedToastIdsRef.current.add(ev.id)}
              onMouseLeave={() => {
                pausedToastIdsRef.current.delete(ev.id)
                scheduleToastDismiss(ev.id)
              }}
              className={`sr-popover-enter pointer-events-auto rounded-2xl p-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.45)] border ${
                isDark ? sty.borderDark : sty.borderLight
              } ${surfaceCls}`}
              role="status"
            >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${sty.dot}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate">
                        {ACTION_LABELS[ev.action] || 'ورود'} · {ev.actor}
                      </div>
                      <div className={`text-[11px] flex items-center gap-2 mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        <span className="inline-flex items-center gap-1">
                          <DevIcon size={12} />
                          {ev.device || 'نامشخص'}
                        </span>
                        <span className="font-mono" dir="ltr">{ev.ip || '—'}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissToast(ev.id)}
                    aria-label="بستن اعلان"
                    className={`p-1 rounded-lg cursor-pointer ${isDark ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-black/[0.06]'}`}
                  >
                    <X size={14} />
                  </button>
                </div>

                {ev.reasons?.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {ev.reasons.map((r) => (
                      <span
                        key={r}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          isDark ? sty.pillDark : sty.pillLight
                        }`}
                      >
                        {REASON_LABELS[r] || r}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{when(ev.ts)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      dismissToast(ev.id)
                      goAdminTab(ev.action === 'passkey.otp.request' ? 'passkey_otp' : 'online')
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold text-white cursor-pointer transition-colors ${
                      ev.action === 'passkey.otp.request'
                        ? 'bg-amber-600 hover:bg-amber-500'
                        : 'bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    {ev.action === 'passkey.otp.request' ? 'بررسی درخواست OTP' : 'مشاهده نشست‌ها'}
                  </button>
                </div>
              </div>
            )
          })}
      </div>
    </>
  )
}
