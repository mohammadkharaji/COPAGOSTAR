import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Mail, Search, X } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'

const TIER_ROLE_PRESETS = {
  executive: ['مدیرعامل', 'مدیر عامل', 'معاونت فروش', 'ادمین', 'ادمین 2'],
  branch_manager: ['مدیر شعبه', 'مدیر ناحیه', 'مدیر واحد زنجیره‌ای'],
  supervisor: ['سرپرست شعبه', 'سرپرست زنجیره‌ای'],
  vip: ['مدیر VIP', 'دستیار VIP', 'سرپرست VIP'],
  business_manager: ['مدیر بیزینس', 'دستیار بیزینس'],
}

const isValidEmail = (s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(s || '').trim())

/**
 * Searchable, role-filtered email combobox backed by system users (`/api/admin/users`).
 * Supports single-select (`multiple=false`) and multi-select (`multiple=true`) modes,
 * plus optional manual custom email entry.
 */
export default function SearchableEmailSelect({
  users = [],
  roles = [],
  tier = '',
  value = '',
  values = [],
  multiple = false,
  onChange,
  placeholder = 'انتخاب یا جستجوی ایمیل کاربر…',
  ariaLabel = 'انتخاب ایمیل کاربر',
  allowCustom = true,
  className = '',
}) {
  const { isDark } = useAppearance()
  const rootRef = useRef(null)
  const searchInputRef = useRef(null)

  const tierRoles = useMemo(() => TIER_ROLE_PRESETS[tier] || [], [tier])
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedRole, setSelectedRole] = useState(() => (tierRoles.length > 0 ? '__tier__' : '__all__'))

  useEffect(() => {
    setSelectedRole(tierRoles.length > 0 ? '__tier__' : '__all__')
  }, [tier, tierRoles.length])

  useEffect(() => {
    if (!open) return undefined
    const onDocClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus())
    }
  }, [open])

  const usersWithEmail = useMemo(() => {
    return (users || [])
      .filter((u) => u && u.is_active !== false && isValidEmail(u.email))
      .map((u) => ({
        id: u.id,
        username: String(u.username || '').trim(),
        display_name: String(u.display_name || '').trim() || String(u.username || '').trim(),
        email: String(u.email || '').trim(),
        role: String(u.role || '').trim(),
        branches: Array.isArray(u.branches) ? u.branches : [],
        supervisors: Array.isArray(u.supervisors) ? u.supervisors : [],
        business_managers: Array.isArray(u.business_managers) ? u.business_managers : [],
      }))
  }, [users])

  const roleOptions = useMemo(() => {
    const names = new Set()
    for (const r of roles || []) {
      const n = typeof r === 'string' ? r : r?.name
      if (n && String(n).trim()) names.add(String(n).trim())
    }
    for (const u of usersWithEmail) {
      if (u.role) names.add(u.role)
    }
    return [...names].sort((a, b) => a.localeCompare(b, 'fa'))
  }, [roles, usersWithEmail])

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const tierSet = new Set(tierRoles)
    return usersWithEmail.filter((u) => {
      if (selectedRole === '__tier__' && tierSet.size > 0) {
        if (!tierSet.has(u.role)) return false
      } else if (selectedRole !== '__all__' && selectedRole !== '__tier__') {
        if (u.role !== selectedRole) return false
      }
      if (!q) return true
      return (
        u.email.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      )
    })
  }, [usersWithEmail, selectedRole, tierRoles, query])

  const selectedSet = useMemo(() => {
    if (multiple) {
      return new Set((values || []).map((v) => String(v || '').trim().toLowerCase()).filter(Boolean))
    }
    const v = String(value || '').trim().toLowerCase()
    return v ? new Set([v]) : new Set()
  }, [multiple, value, values])

  const selectedSingleUser = useMemo(() => {
    if (multiple || !value) return null
    const low = String(value).trim().toLowerCase()
    return usersWithEmail.find((u) => u.email.toLowerCase() === low) || null
  }, [multiple, value, usersWithEmail])

  const pickUser = (u) => {
    if (multiple) {
      const low = u.email.toLowerCase()
      const current = Array.isArray(values) ? values : []
      const exists = current.some((v) => String(v).trim().toLowerCase() === low)
      const next = exists
        ? current.filter((v) => String(v).trim().toLowerCase() !== low)
        : [...current, u.email]
      onChange?.(next, u)
    } else {
      onChange?.(u.email, u)
      setOpen(false)
      setQuery('')
    }
  }

  const pickCustomEmail = () => {
    const trimmed = query.trim()
    if (!isValidEmail(trimmed)) return
    if (multiple) {
      const low = trimmed.toLowerCase()
      const current = Array.isArray(values) ? values : []
      if (!current.some((v) => String(v).trim().toLowerCase() === low)) {
        onChange?.([...current, trimmed], null)
      }
      setQuery('')
    } else {
      onChange?.(trimmed, null)
      setOpen(false)
      setQuery('')
    }
  }

  const removeMultiEmail = (emailToRemove) => {
    const low = String(emailToRemove).trim().toLowerCase()
    const next = (values || []).filter((v) => String(v).trim().toLowerCase() !== low)
    onChange?.(next, null)
  }

  const canUseCustom =
    allowCustom &&
    isValidEmail(query) &&
    !filteredUsers.some((u) => u.email.toLowerCase() === query.trim().toLowerCase())

  const triggerCls = isDark
    ? 'bg-black/30 border-white/10 text-slate-100 hover:border-white/20'
    : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'

  const panelCls = isDark
    ? 'bg-[var(--sr-bg-surface)] border-white/15 text-slate-100 shadow-2xl'
    : 'bg-white border-slate-200 text-slate-900 shadow-xl'

  const inputCls = isDark
    ? 'bg-black/30 border-white/10 text-slate-100 placeholder-slate-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {/* Trigger button */}
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((o) => !o)}
        className={`w-full min-h-[36px] rounded-xl border px-3 py-1.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${triggerCls}`}
      >
        <div className="min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden text-right">
          <Mail size={13} className="text-emerald-500 shrink-0" />
          {!multiple ? (
            value ? (
              <span className="truncate flex items-center gap-1.5 min-w-0">
                <span dir="ltr" className="font-mono truncate">
                  {value}
                </span>
                {selectedSingleUser && (
                  <span className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    ({selectedSingleUser.display_name})
                  </span>
                )}
              </span>
            ) : (
              <span className={`truncate ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                {placeholder}
              </span>
            )
          ) : (values || []).length > 0 ? (
            <span className="truncate font-semibold">
              {(values || []).length} گیرنده انتخاب شده — برای افزودن یا جستجو کلیک کنید
            </span>
          ) : (
            <span className={`truncate ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              {placeholder}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!multiple && value && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="پاک کردن ایمیل"
              onClick={(e) => {
                e.stopPropagation()
                onChange?.('', null)
              }}
              className="p-0.5 rounded hover:bg-rose-500/15 hover:text-rose-400 text-slate-400 transition-colors"
            >
              <X size={12} />
            </span>
          )}
          <ChevronDown size={14} className={`text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {/* Multi-select chips */}
      {multiple && (values || []).length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {(values || []).map((em) => {
            const match = usersWithEmail.find((u) => u.email.toLowerCase() === String(em).toLowerCase())
            return (
              <span
                key={em}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                  isDark
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {match && <span className="font-bold">{match.display_name}</span>}
                <span dir="ltr" className="font-mono text-[10px] opacity-85">
                  {em}
                </span>
                <button
                  type="button"
                  onClick={() => removeMultiEmail(em)}
                  aria-label={`حذف ${em}`}
                  className="text-slate-400 hover:text-rose-500 cursor-pointer transition-colors"
                >
                  <X size={11} />
                </button>
              </span>
            )
          })}
        </div>
      )}

      {/* Dropdown panel */}
      {open && (
        <div
          className={`absolute z-40 mt-1.5 w-full min-w-[280px] rounded-xl border p-2.5 space-y-2 ${panelCls}`}
        >
          {/* Role filter + search input */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <select
              aria-label="فیلتر بر اساس نقش کاربر"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className={`w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${inputCls}`}
            >
              {tierRoles.length > 0 && (
                <option value="__tier__">نقش‌های مرتبط با این بخش</option>
              )}
              <option value="__all__">همه نقش‌ها ({usersWithEmail.length})</option>
              {roleOptions.map((rName) => (
                <option key={rName} value={rName}>
                  {rName}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (canUseCustom) pickCustomEmail()
                    else if (filteredUsers.length === 1) pickUser(filteredUsers[0])
                  }
                }}
                placeholder="جستجوی نام یا ایمیل…"
                aria-label="جستجوی ایمیل کاربر"
                className={`w-full rounded-lg border pr-7 pl-2.5 py-1.5 text-[11px] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${inputCls}`}
              />
            </div>
          </div>

          {/* Options list */}
          <div role="listbox" className="max-h-52 overflow-y-auto space-y-1">
            {filteredUsers.map((u) => {
              const isSelected = selectedSet.has(u.email.toLowerCase())
              return (
                <button
                  key={`${u.id || u.username}-${u.email}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => pickUser(u)}
                  className={`w-full text-right rounded-lg px-2.5 py-2 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected
                      ? isDark
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : 'bg-emerald-50 text-emerald-900'
                      : isDark
                        ? 'hover:bg-white/[0.06] text-slate-200'
                        : 'hover:bg-slate-100 text-slate-800'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold truncate">{u.display_name}</span>
                      {u.role && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            isDark ? 'bg-white/[0.08] text-slate-300' : 'bg-slate-200/80 text-slate-700'
                          }`}
                        >
                          {u.role}
                        </span>
                      )}
                    </div>
                    <div dir="ltr" className={`font-mono text-[11px] text-left truncate mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      {u.email}
                    </div>
                  </div>
                  {isSelected && <Check size={14} className="text-emerald-500 shrink-0" />}
                </button>
              )
            })}

            {filteredUsers.length === 0 && !canUseCustom && (
              <div className={`px-2.5 py-3 text-center text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {usersWithEmail.length === 0
                  ? 'هیچ کاربری با ایمیل ثبت‌شده یافت نشد.'
                  : 'کاربری با این نقش یا عبارت جستجو یافت نشد.'}
                {selectedRole === '__tier__' && (
                  <button
                    type="button"
                    onClick={() => setSelectedRole('__all__')}
                    className="block mx-auto mt-1.5 text-emerald-500 hover:underline font-bold cursor-pointer"
                  >
                    نمایش همه نقش‌ها
                  </button>
                )}
              </div>
            )}

            {canUseCustom && (
              <button
                type="button"
                onClick={pickCustomEmail}
                className={`w-full text-right rounded-lg px-2.5 py-2 text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                  isDark
                    ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300'
                    : 'bg-sky-50 hover:bg-sky-100 text-sky-800'
                }`}
              >
                <span>استفاده از ایمیل دلخواه:</span>
                <span dir="ltr" className="font-mono text-[11px]">
                  {query.trim()}
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
