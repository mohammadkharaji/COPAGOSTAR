import { Suspense, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Bell,
  Compass,
  History,
  KeyRound,
  ScanFace,
  Shield,
  Smartphone,
  Store,
  UserPlus,
  Users,
} from 'lucide-react'
import { adminDeleteAllUserFaces, adminDeleteAllUserPasskeys, send, useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa } from './format'
import { AppleCard } from './ui'
import { confirmDialog } from './components/ConfirmDialog'
import { AuditTab, Msg, OnlineTab, TourStatsTab, WidgetTokensTab, useAction } from './admin/AdminActivityTabs'
import {
  EmergencyOtpRequestsTab,
  PASSKEY_POLICY_LABELS,
  PasskeyPolicyBadge,
  UserPasskeyModal,
  isBypassActive,
} from './admin/AdminPasskeyTools'
import ResetPasswordModal from './admin/ResetPasswordModal'
import { lazyWithRetry } from './lib/lazyWithRetry'
const ChainAccessTab = lazyWithRetry(() => import('./admin/ChainAccessTab'))
const LoginAlertsTab = lazyWithRetry(() => import('./admin/LoginAlertsTab'))
const NetworkSecurityTab = lazyWithRetry(() => import('./admin/NetworkSecurityTab'))
const adminTabFallback = <div className="banner" dir="rtl" role="status">در حال بارگذاری…</div>
import {
  Checks,
  PAGE_LABEL,
  RolePermissionsTree,
  SCOPE_LABEL,
  ScopePicker,
  isChainOnlyRole,
  isChainOnlyUser,
  isSharedRole,
  isSharedRoleName,
} from './admin/rbacUi'

/* ---------- کاربران (مویرگی و مشترک) ---------- */
const NEW_USER = { id: null, username: '', display_name: '', email: '', password: '', role_id: '', is_active: true, ip_exempt: false, branches: [], supervisors: [], offices: [], regional_manager: '', trade_supervisors: [], business_managers: [] }

function UsersTab({ options, roles, ver, bump }) {
  const { isDark } = useAppearance()
  const users = useApi('/admin/users', { v: ver })
  const tokenList = useApi('/admin/widget-tokens', { v: ver })
  const [form, setForm] = useState(null)
  const [passkeyUser, setPasskeyUser] = useState(null)
  const [resetPwUser, setResetPwUser] = useState(null)
  const [createdCreds, setCreatedCreds] = useState(null)
  const [q, setQ] = useState('')
  const act = useAction()
  const [isMobileView, setIsMobileView] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  ))
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia('(max-width: 767px)')
    const onChange = (e) => setIsMobileView(e.matches)
    setIsMobileView(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])
  const kgRoles = useMemo(() => roles.filter((r) => !isChainOnlyRole(r)), [roles])
  const kgOptions = useMemo(
    () => ({
      ...options,
      branches: options.scopes_by_core?.kg?.branches ?? options.branches ?? [],
      supervisors: options.scopes_by_core?.kg?.supervisors ?? options.supervisors ?? [],
      offices: options.scopes_by_core?.kg?.offices ?? options.offices ?? [],
    }),
    [options],
  )
  const roleOf = (id) => roles.find((r) => r.id === Number(id))
  const mode = roleOf(form?.role_id)?.scope_mode ?? ''
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const changeRole = (id) => {
    const nextRole = roleOf(id)
    const next = nextRole?.scope_mode ?? ''
    const nextIsRm = String(nextRole?.name || '').trim().replace(/\s+/g, ' ') === 'مدیر ناحیه'
    setForm((f) => ({
      ...f,
      role_id: id,
      ...(next !== mode ? { branches: [], supervisors: [], offices: [], regional_manager: '' } : {}),
      ...(!nextIsRm ? { regional_manager: '' } : {}),
    }))
  }
  // Tokens grouped by owner, so the users table can show who has a widget and let the admin revoke it right there.
  const tokensByUser = useMemo(() => {
    const out = {}
    for (const t of tokenList.data?.tokens ?? []) (out[t.username] ??= []).push(t)
    return out
  }, [tokenList.data])
  const revokeUserTokens = async (u) => {
    const list = tokensByUser[u.username] ?? []
    if (!await confirmDialog({ title: 'ابطال توکن‌های ویجت', message: `همهٔ ${fa(list.length)} توکن ویجت کاربر «${u.username}» باطل شود؟ ویجت آن دستگاه‌ها تا ساخت توکن تازه به‌روز نمی‌شود.`, confirmLabel: 'ابطال همه' })) return
    await act.run(async () => {
      for (const t of list) await send('POST', `/admin/widget-tokens/${t.id}/revoke`)
    }, `توکن‌های «${u.username}» باطل شد.`)
    bump()
  }
  const open = (u) => {
    act.setMsg(null)
    if (!u) {
      setForm({ ...NEW_USER })
      return
    }
    const uBranches = u.branches ?? []
    const matchedRm = (options.regional_managers ?? []).find(
      (rm) =>
        rm.branches.length > 0 &&
        rm.branches.length === uBranches.length &&
        rm.branches.every((b) => uBranches.includes(b)),
    )
    setForm({
      id: u.id,
      username: u.username,
      display_name: u.display_name ?? '',
      email: u.email ?? '',
      password: '',
      role_id: String(u.role_id),
      is_active: u.is_active,
      ip_exempt: Boolean(u.ip_exempt),
      branches: uBranches,
      supervisors: u.supervisors ?? [],
      offices: u.offices ?? [],
      regional_manager: matchedRm?.name ?? '',
      trade_supervisors: u.trade_supervisors ?? [],
      business_managers: u.business_managers ?? [],
    })
  }
  const submit = async (e) => {
    e.preventDefault()
    const f = form
    const body = {
      display_name: f.display_name.trim(), email: (f.email ?? '').trim().toLowerCase(), role_id: Number(f.role_id), is_active: f.is_active, ip_exempt: Boolean(f.ip_exempt),
      branches: mode === 'branch' ? f.branches : [], supervisors: mode === 'supervisor' ? f.supervisors : [],
      offices: mode === 'office' ? f.offices : [],
      regional_manager: mode === 'branch' && f.regional_manager ? f.regional_manager : null,
      trade_supervisors: f.trade_supervisors ?? [],
      business_managers: f.business_managers ?? [],
    }
    setCreatedCreds(null)
    const ok = await act.run(async () => {
      if (f.id == null) {
        const res = await send('POST', '/admin/users', {
          ...body,
          username: f.username.trim(),
          password: '',
          must_change_password: false,
        })
        if (res?.generated_password) {
          setCreatedCreds({ username: res.username, password: res.generated_password, email: res.email || '' })
        }
        return res
      } else {
        await send('PATCH', `/admin/users/${f.id}`, body)
        if (f.password) await send('POST', `/admin/users/${f.id}/reset-password`, { password: f.password, must_change_password: false })
        return null
      }
    }, (res) => {
      if (f.id != null) return f.password ? 'تغییرات ذخیره و رمز عبور بازنشانی شد.' : 'تغییرات ذخیره شد.'
      if (res?.welcome_email_status === 'queued') {
        return `کاربر ایجاد شد؛ رمز تصادفی و ایمیل خوش‌آمدگویی (همراه با لینک سامانه) به ${body.email} ارسال شد.`
      }
      if (res?.welcome_email_status === 'skipped_not_configured') {
        return 'کاربر با رمز تصادفی ایجاد شد (سرور ایمیل پیکربندی نشده؛ رمز اولیه را از کادر زیر کپی کنید).'
      }
      return 'کاربر با رمز تصادفی ایجاد شد (ایمیلی ثبت نشده؛ رمز اولیه را از کادر زیر کپی کنید).'
    })
    bump()
    if (ok) setForm(null)
  }
  const revokeAllPasskeys = async (u) => {
    if (!await confirmDialog({ title: 'حذف همهٔ کلیدهای عبور', message: `همهٔ ${fa(u.passkey_count)} کلید عبور (Passkey) کاربر «${u.username}» حذف شود؟`, confirmLabel: 'حذف همه' })) return
    await act.run(() => adminDeleteAllUserPasskeys(u.id), `همهٔ کلیدهای عبور «${u.username}» حذف شد.`)
    bump()
  }
  const revokeAllFaces = async (u) => {
    if (!await confirmDialog({ title: 'حذف همهٔ چهره‌ها', message: `همهٔ ${fa(u.face_count)} چهره ثبت‌شده کاربر «${u.username}» حذف شود؟`, confirmLabel: 'حذف همه' })) return
    await act.run(() => adminDeleteAllUserFaces(u.id), `همهٔ چهره‌های ثبت‌شده «${u.username}» حذف شد.`)
    bump()
  }
  const deactivate = async (u) => {
    if (!await confirmDialog({ title: 'غیرفعال‌سازی کاربر', message: `کاربر «${u.username}» غیرفعال شود؟ نشست‌های باز او بسته می‌شود.`, confirmLabel: 'غیرفعال‌سازی' })) return
    await act.run(() => send('POST', `/admin/users/${u.id}/deactivate`), `کاربر «${u.username}» غیرفعال شد.`)
    bump()
  }
  const reactivate = async (u) => {
    await act.run(() => send('PATCH', `/admin/users/${u.id}`, { is_active: true }), `کاربر «${u.username}» دوباره فعال شد.`)
    bump()
  }
  const remove = async (u) => {
    if (!await confirmDialog({ title: 'حذف دائمی کاربر', message: `کاربر «${u.username}» برای همیشه حذف شود؟ این کار برگشت‌پذیر نیست و نشست‌ها و توکن‌های ویجت او هم پاک می‌شوند.`, confirmLabel: 'حذف دائمی' })) return
    await act.run(() => send('DELETE', `/admin/users/${u.id}`), `کاربر «${u.username}» حذف شد.`)
    bump()
  }
  const scopeText = (u) => (u.scope_mode === 'all' ? 'همهٔ داده‌ها' : u.scope_mode === 'branch' ? `${fa(u.branches.length)} شعبه` : u.scope_mode === 'office' ? `${fa((u.offices ?? []).length)} دفتر` : u.scope_mode === 'supervisor' ? `${fa(u.supervisors.length)} سرپرست` : '—')
  const emptyScope = (u) => (u.scope_mode === 'branch' && !u.branches.length) || (u.scope_mode === 'office' && !(u.offices ?? []).length) || (u.scope_mode === 'supervisor' && !u.supervisors.length)
  const needle = q.trim().toLowerCase()
  const kgUsers = (users.data ?? []).filter((u) => !isChainOnlyUser(u, roleOf))
  const rows = kgUsers.filter((u) => !needle || `${u.username} ${u.display_name ?? ''} ${u.role}`.toLowerCase().includes(needle))

  return (
    <AppleCard
      title="کاربران سامانه"
      subtitle="مدیریت حساب‌ها، نقش‌ها و دامنهٔ دادهٔ فروش مویرگی (کوپا گستر) و کاربران مشترک"
      badge={users.data ? `${fa(kgUsers.length)} کاربر` : 'در حال بارگذاری'}
      action={
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 active:scale-95 transition-[background-color,border-color,color,transform,opacity] cursor-pointer"
            onClick={() => open(null)}
            disabled={!kgRoles.length}
          >
            <UserPlus size={15} />
            <span>کاربر جدید</span>
          </button>
        </div>
      }
    >
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="relative w-72">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجوی کاربر یا نقش…"
            className={`w-full border rounded-xl px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
              isDark ? 'bg-white/5 border-white/10 text-slate-100 placeholder-slate-500' : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
            }`}
          />
        </div>
      </div>

      {!kgRoles.length && <div className="text-xs text-amber-800 bg-amber-500/10 p-3 rounded-xl mb-4" role="status">برای ساخت کاربر ابتدا در زبانهٔ «نقش‌ها و دسترسی‌ها» یک نقش بسازید.</div>}
      <Msg msg={act.msg} />
      {createdCreds && (
        <div className={`mb-4 p-4 rounded-2xl border flex items-center justify-between flex-wrap gap-3 text-xs ${
          isDark ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <div className="space-y-1">
            <div className="font-bold">رمز عبور اولیه (تصادفی) کاربر «{createdCreds.username}» — تغییر در ورود اول الزامی است:</div>
            <div className="flex items-center gap-2">
              <code dir="ltr" className={`px-2.5 py-1 rounded-lg border font-bold select-all ${isDark ? 'bg-black/30 border-white/10 text-emerald-300' : 'bg-white border-emerald-200 text-emerald-800'}`}>
                {createdCreds.password}
              </code>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(createdCreds.password)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200'}`}
              >
                کپی رمز
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCreatedCreds(null)}
            className="px-3 py-1 rounded-lg font-semibold bg-black/10 hover:bg-black/15 cursor-pointer"
          >
            بستن
          </button>
        </div>
      )}

      {form && (
        <form className={`mb-6 p-5 rounded-2xl border space-y-4 ${
          isDark ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15' : 'bg-[#F5F5F7] border-black/[0.05]'
        }`} onSubmit={submit}>
          <h3 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{form.id == null ? 'کاربر جدید' : `ویرایش «${form.username}»`}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نام کاربری</label>
              <input
                dir="ltr"
                value={form.username}
                onChange={(e) => set({ username: e.target.value })}
                required={form.id == null}
                disabled={form.id != null}
                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              />
            </div>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نام نمایشی</label>
              <input
                value={form.display_name}
                onChange={(e) => set({ display_name: e.target.value })}
                maxLength={100}
                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              />
            </div>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>ایمیل (ارسال اطلاعات ورود، خوش‌آمدگویی و OTP)</label>
              <input
                type="email"
                dir="ltr"
                value={form.email ?? ''}
                onChange={(e) => set({ email: e.target.value })}
                maxLength={160}
                placeholder="name@amadehlaziz.com"
                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              />
            </div>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                {form.id == null ? 'رمز عبور اولیه' : 'رمز عبور جدید (اختیاری)'}
              </label>
              {form.id == null ? (
                <div className={`w-full border rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
                  isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}>
                  تولید خودکار رمز تصادفی امن + ارسال به ایمیل
                </div>
              ) : (
                <input
                  type="password"
                  dir="ltr"
                  value={form.password}
                  onChange={(e) => set({ password: e.target.value })}
                  minLength={8}
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                    isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                  }`}
                />
              )}
            </div>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نقش</label>
              <select
                value={form.role_id}
                onChange={(e) => changeRole(e.target.value)}
                required
                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                  isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              >
                <option value="">انتخاب نقش…</option>
                {kgRoles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-6 flex-wrap pt-1">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="user_active_check"
                checked={form.is_active}
                onChange={(e) => set({ is_active: e.target.checked })}
                className="rounded"
              />
              <label htmlFor="user_active_check" className={`text-xs font-medium ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>حساب فعال</label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="user_ip_exempt_check"
                checked={Boolean(form.ip_exempt)}
                onChange={(e) => set({ ip_exempt: e.target.checked })}
                className="rounded"
              />
              <label htmlFor="user_ip_exempt_check" className={`text-xs font-medium ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>
                دسترسی از هر IP (معاف از محدودیت رنج IP)
              </label>
            </div>
          </div>

          <div className={`p-4 rounded-xl border space-y-2 ${
            isDark ? 'bg-white/[0.02] border-white/10' : 'bg-white border-black/[0.05]'
          }`}>
            <span className={`text-xs font-bold block ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>دامنهٔ داده{mode ? ` · ${SCOPE_LABEL[mode] ?? mode}` : ''}</span>
            <ScopePicker
              key={`${mode}-${roleOf(form.role_id)?.name ?? ''}`}
              mode={mode}
              roleName={roleOf(form.role_id)?.name ?? ''}
              options={kgOptions}
              branches={form.branches}
              supervisors={form.supervisors}
              offices={form.offices}
              regionalManager={form.regional_manager ?? ''}
              onBranches={(v) => set({ branches: v })}
              onSupervisors={(v) => set({ supervisors: v })}
              onOffices={(v) => set({ offices: v })}
              onRegionalManager={(rm, brs) => set({ regional_manager: rm, branches: brs })}
            />
          </div>

          {(options.trade_supervisors ?? []).length > 0 && (
            <div className={`p-4 rounded-xl border space-y-2 ${
              isDark ? 'bg-white/[0.02] border-white/10' : 'bg-white border-black/[0.05]'
            }`}>
              <span className={`text-xs font-bold block ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>محدودیت سرپرست ترید (فقط منوی مشتریان VIP)</span>
              <p className="text-xs text-slate-400">در صورت خالی بودن، کاربر همهٔ سرپرستان ترید مجاز در شعبه خود را می‌بیند.</p>
              <Checks
                items={(options.trade_supervisors ?? []).map((t) => [t, t])}
                value={form.trade_supervisors ?? []}
                onChange={(v) => set({ trade_supervisors: v })}
                label="سرپرستان ترید"
              />
            </div>
          )}

          <div className={`p-4 rounded-xl border space-y-2 ${
            isDark ? 'bg-white/[0.02] border-white/10' : 'bg-white border-black/[0.05]'
          }`}>
            <span className={`text-xs font-bold block ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>مدیر بیزینس / گروه کالایی تحت مدیریت (منوی گزارش مدیران بیزینس)</span>
            <p className="text-xs text-slate-400">نام مدیر بیزینس متناظر با این حساب کاربری را انتخاب کنید تا فقط گزارش گروه‌های کالایی خودش را ببیند.</p>
            {(options.business_managers ?? []).length > 0 ? (
              <Checks
                items={(options.business_managers ?? []).map((bm) => [bm.name, bm.name, (bm.product_groups ?? []).join('، ')])}
                value={form.business_managers ?? []}
                onChange={(v) => set({ business_managers: v })}
                label="مدیران بیزینس"
              />
            ) : (
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>فایل مدیران بیزینس هنوز در صفحه سلامت داده بارگزاری نشده است.</p>
            )}
            {['مدیر بیزینس', 'دستیار بیزینس'].includes(roleOf(form.role_id)?.name) && !(form.business_managers ?? []).length && (
              <div className="text-xs text-amber-700 bg-amber-500/10 p-3 rounded-xl" role="status">
                هیچ مدیر بیزینسی انتخاب نشده است؛ این کاربر به هیچ گروه کالایی دسترسی نخواهد داشت.
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
              disabled={act.busy}
            >
              {form.id == null ? 'ایجاد کاربر' : 'ذخیره تغییرات'}
            </button>
            <button
              type="button"
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
              }`}
              onClick={() => { setForm(null); act.setMsg(null) }}
            >
              انصراف
            </button>
          </div>
        </form>
      )}

      {users.error && <div className="banner err" role="alert">دریافت کاربران ناموفق بود.</div>}
      {users.loading && !users.data && <div className="banner">در حال بارگذاری…</div>}
      {users.data && (rows.length ? (
        isMobileView ? (
        /* Mobile stacked user cards (all actions directly accessible on narrow phones) */
        <div className="space-y-2.5">
          {rows.map((u) => {
            const uRole = roleOf(u.role_id)
            const sharedNonAdmin = !u.is_admin && (isSharedRole(uRole) || (Array.isArray(u.cores) && u.cores.includes('kg') && u.cores.includes('ch')))
            const t = tokensByUser[u.username] ?? []
            return (
              <div
                key={u.id}
                className={`rounded-2xl border p-3 space-y-2.5 text-right ${
                  isDark ? 'bg-white/[0.025] border-white/[0.08]' : 'bg-slate-50/80 border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className={`font-bold text-sm truncate ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`} dir="ltr">{u.username}</div>
                    <div className={`text-xs truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{u.display_name || '—'}</div>
                    {u.email && (
                      <div className={`text-[11px] font-mono truncate ${isDark ? 'text-sky-300/90' : 'text-sky-700'}`} dir="ltr">{u.email}</div>
                    )}
                  </div>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${
                    u.is_active
                      ? isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'
                      : isDark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-500/15 text-rose-700'
                  }`}>
                    {u.is_active ? 'فعال' : 'غیرفعال'}
                  </span>
                </div>
                <div className="flex items-center flex-wrap gap-1.5 text-xs">
                  <span className={`font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{u.role}</span>
                  {u.is_admin && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/15 text-amber-700'}`}>مدیر</span>
                  )}
                  {sharedNonAdmin && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${isDark ? 'bg-cyan-500/20 text-cyan-300' : 'bg-cyan-50 text-cyan-800'}`}>مشترک</span>
                  )}
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>· {scopeText(u)}</span>
                  {t.length > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'}`}>
                      {fa(t.length)} دستگاه ویجت
                    </span>
                  )}
                  {(u.face_count ?? 0) > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
                      چهره: {fa(u.face_count)}
                    </span>
                  )}
                  {(u.passkey_count ?? 0) > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-50 text-sky-700'}`}>
                      {fa(u.passkey_count)} کلید عبور
                    </span>
                  )}
                  {isBypassActive(u.passkey_bypass_until) && (
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-50 text-amber-800'}`}>
                      معافیت رمز فعال
                    </span>
                  )}
                </div>
                <div className={`flex items-center flex-wrap gap-1.5 pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`}>
                  <button
                    type="button"
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-black/[0.05] hover:bg-black/[0.09] text-[#1D1D1F]'}`}
                    onClick={() => open(u)}
                  >
                    ویرایش
                  </button>
                  <button
                    type="button"
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${isDark ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300' : 'bg-amber-50 hover:bg-amber-100 text-amber-800'}`}
                    onClick={() => setResetPwUser(u)}
                  >
                    ریست رمز
                  </button>
                  <button
                    type="button"
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${isDark ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300' : 'bg-sky-50 hover:bg-sky-100 text-sky-800'}`}
                    onClick={() => setPasskeyUser(u)}
                  >
                    کلید عبور
                  </button>
                  {(u.face_count ?? 0) > 0 && (
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-50"
                      onClick={() => revokeAllFaces(u)}
                      disabled={act.busy}
                    >
                      حذف چهره
                    </button>
                  )}
                  {(u.passkey_count ?? 0) > 0 && (
                    <button
                      type="button"
                      className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer bg-rose-600 hover:bg-rose-500 text-white transition-colors disabled:opacity-50"
                      onClick={() => revokeAllPasskeys(u)}
                      disabled={act.busy}
                    >
                      حذف Passkey
                    </button>
                  )}
                  {u.is_active ? (
                    <button
                      type="button"
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${isDark ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700'}`}
                      onClick={() => deactivate(u)}
                      disabled={act.busy}
                    >
                      غیرفعال‌سازی
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${isDark ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300' : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700'}`}
                      onClick={() => reactivate(u)}
                      disabled={act.busy}
                    >
                      فعال‌سازی
                    </button>
                  )}
                  <button
                    type="button"
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${isDark ? 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-200' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-800'}`}
                    onClick={() => remove(u)}
                    disabled={act.busy}
                  >
                    حذف
                  </button>
                </div>
              </div>
            )
          })}
        </div>
        ) : (
        /* Desktop / Tablet users table */
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                <th className="py-3 px-3 font-semibold">نام کاربری</th>
                <th className="py-3 px-3 font-semibold">نام نمایشی</th>
                <th className="py-3 px-3 font-semibold">نقش</th>
                <th className="py-3 px-3 font-semibold">دامنهٔ داده</th>
                <th className="py-3 px-3 font-semibold">ویجت</th>
                <th className="py-3 px-3 font-semibold">وضعیت</th>
                <th className="py-3 px-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => {
                const uRole = roleOf(u.role_id)
                const sharedNonAdmin = !u.is_admin && (isSharedRole(uRole) || (Array.isArray(u.cores) && u.cores.includes('kg') && u.cores.includes('ch')))
                return (
                <tr key={u.id} className={`border-b transition-colors ${isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'}`}>
                  <td className={`py-3 px-3 font-medium ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`} dir="ltr">
                    <div>{u.username}</div>
                    {u.email && (
                      <div className={`text-[11px] font-mono font-normal ${isDark ? 'text-sky-300/90' : 'text-sky-700'}`}>{u.email}</div>
                    )}
                  </td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>{u.display_name || '—'}</td>
                  <td className="py-3 px-3">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{u.role}</span>
                      {u.is_admin && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/15 text-amber-700'}`}>
                          مدیر
                        </span>
                      )}
                      {sharedNonAdmin && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-cyan-500/20 text-cyan-300' : 'bg-cyan-50 text-cyan-800'}`}>
                          مشترک
                        </span>
                      )}
                      {!u.is_admin && u.ip_exempt && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-blue-500/20 text-blue-300' : 'bg-blue-50 text-blue-700'}`}>
                          هر IP
                        </span>
                      )}
                      {(u.face_count ?? 0) > 0 && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
                          چهره: {fa(u.face_count)}
                        </span>
                      )}
                      {(u.passkey_count ?? 0) > 0 && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-50 text-sky-700'}`}>
                          {fa(u.passkey_count)} کلید عبور
                        </span>
                      )}
                      {isBypassActive(u.passkey_bypass_until) && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-50 text-amber-800'}`}>
                          معافیت رمز
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className={isDark ? 'text-slate-400' : 'text-[#86868B]'}>{scopeText(u)}</span>
                      {emptyScope(u) && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-500/10 text-rose-700'}`}>
                          بدون دامنه
                        </span>
                      )}
                      {(u.business_managers ?? []).length > 0 && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-teal-500/20 text-teal-300' : 'bg-teal-50 text-teal-700'}`}>
                          {u.business_managers.join('، ')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    {(() => {
                      const t = tokensByUser[u.username] ?? []
                      if (!t.length) return <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-[#86868B]'}`}>—</span>
                      return (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'}`}>
                            {fa(t.length)} دستگاه
                          </span>
                          <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{t.map((x) => x.device).join('، ')}</span>
                          <button
                            type="button"
                            className={`px-2 py-0.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700'}`}
                            onClick={() => revokeUserTokens(u)}
                            disabled={act.busy}
                          >
                            ابطال توکن
                          </button>
                        </div>
                      )
                    })()}
                  </td>
                  <td className="py-3 px-3">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      u.is_active
                        ? isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/15 text-emerald-700'
                        : isDark ? 'bg-rose-500/20 text-rose-300' : 'bg-rose-500/15 text-rose-700'
                    }`}>
                      {u.is_active ? 'فعال' : 'غیرفعال'}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#1D1D1F]'}`}
                        onClick={() => open(u)}
                      >
                        ویرایش
                      </button>
                      <button
                        type="button"
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300' : 'bg-amber-50 hover:bg-amber-100 text-amber-800'}`}
                        onClick={() => setResetPwUser(u)}
                      >
                        ریست رمز
                      </button>
                      <button
                        type="button"
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300' : 'bg-sky-50 hover:bg-sky-100 text-sky-800'}`}
                        onClick={() => setPasskeyUser(u)}
                      >
                        کلید عبور
                      </button>
                      {(u.face_count ?? 0) > 0 && (
                        <button
                          type="button"
                          className="px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                          onClick={() => revokeAllFaces(u)}
                          disabled={act.busy}
                        >
                          حذف چهره
                        </button>
                      )}
                      {(u.passkey_count ?? 0) > 0 && (
                        <button
                          type="button"
                          className="px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                          onClick={() => revokeAllPasskeys(u)}
                          disabled={act.busy}
                        >
                          حذف Passkey
                        </button>
                      )}
                      {u.is_active ? (
                        <button
                          type="button"
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700'}`}
                          onClick={() => deactivate(u)}
                          disabled={act.busy}
                        >
                          غیرفعال‌سازی
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300' : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700'}`}
                          onClick={() => reactivate(u)}
                          disabled={act.busy}
                        >
                          فعال‌سازی
                        </button>
                      )}
                      <button
                        type="button"
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-200' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-800'}`}
                        onClick={() => remove(u)}
                        disabled={act.busy}
                      >
                        حذف
                      </button>
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        )
      ) : <div className="text-center py-10 text-xs text-[#86868B]">{kgUsers.length ? 'کاربری با این جستجو پیدا نشد.' : 'هنوز کاربری ساخته نشده است.'}</div>)}
      {passkeyUser && (
        <UserPasskeyModal
          user={passkeyUser}
          onClose={() => setPasskeyUser(null)}
          onChanged={bump}
        />
      )}
      {resetPwUser && (
        <ResetPasswordModal
          user={resetPwUser}
          onClose={() => setResetPwUser(null)}
          onDone={bump}
        />
      )}
    </AppleCard>
  )
}

/* ---------- نقش‌ها (مویرگی و مشترک) ---------- */
const NEW_ROLE = { id: null, name: '', description: '', pages: [], cores: ['kg'], scope_mode: 'all', is_admin: false, passkey_policy: 'required', user_count: 0, original_mode: 'all' }

function RolesTab({ options, roles, bump }) {
  const { isDark } = useAppearance()
  const [form, setForm] = useState(null)
  const act = useAction()
  const [isMobileView, setIsMobileView] = useState(() => (
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  ))
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined
    const mq = window.matchMedia('(max-width: 767px)')
    const onChange = (e) => setIsMobileView(e.matches)
    setIsMobileView(mq.matches)
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])
  const kgRoles = useMemo(() => roles.filter((r) => !isChainOnlyRole(r)), [roles])
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const coreItems = Object.entries(options.cores ?? {})
  const allCoreKeys = Object.keys(options.cores ?? {})
  const allPageKeys = options.pages ?? []
  const adminOnlySet = new Set(options.admin_only_pages ?? ['health'])
  const locked = form && form.id != null && form.user_count > 0
  const toggleAdmin = (nextAdmin, customPages = null) => {
    setForm((f) => {
      if (!f) return f
      if (nextAdmin) {
        return {
          ...f,
          is_admin: true,
          pages: [...new Set([...(customPages ?? f.pages), ...allPageKeys])],
          cores: allCoreKeys.length ? allCoreKeys : f.cores,
          ...(!(f.id != null && f.user_count > 0) ? { scope_mode: 'all' } : {}),
        }
      }
      const nextPages = (customPages ?? f.pages).filter((p) => !adminOnlySet.has(p))
      const nextCores = isSharedRoleName(f.name) ? (allCoreKeys.length ? allCoreKeys : ['kg', 'ch']) : ['kg']
      return { ...f, is_admin: false, pages: nextPages, cores: nextCores }
    })
  }
  const open = (r) => {
    act.setMsg(null)
    setForm(r ? { ...r, description: r.description ?? '', passkey_policy: 'required', original_mode: r.scope_mode } : { ...NEW_ROLE })
  }
  const submit = async (e) => {
    e.preventDefault()
    const f = form
    const name = f.name.trim()
    const coresToSave = f.is_admin
      ? (allCoreKeys.length ? allCoreKeys : ['kg', 'ch'])
      : isSharedRoleName(name)
      ? (f.cores.length ? f.cores : ['kg', 'ch'])
      : ['kg']
    const body = { name, description: f.description.trim(), pages: f.pages, cores: coresToSave, is_admin: f.is_admin, passkey_policy: 'required' }
    if (f.id == null || f.scope_mode !== f.original_mode) body.scope_mode = f.scope_mode
    const ok = await act.run(
      () => (f.id == null ? send('POST', '/admin/roles', body) : send('PATCH', `/admin/roles/${f.id}`, body)),
      f.id == null ? 'نقش ایجاد شد.' : 'نقش ذخیره شد.',
    )
    bump()
    if (ok) setForm(null)
  }
  const remove = async (r) => {
    if (!await confirmDialog({ title: 'حذف نقش', message: `نقش «${r.name}» حذف شود؟`, confirmLabel: 'حذف نقش' })) return
    await act.run(() => send('DELETE', `/admin/roles/${r.id}`), `نقش «${r.name}» حذف شد.`)
    bump()
  }
  const seed = async () => {
    await act.run(() => send('POST', '/admin/roles/defaults'), (r) => (r.created?.length ? `نقش‌های ساخته‌شده: ${r.created.join('، ')}` : 'همهٔ نقش‌های پیش‌فرض از قبل وجود دارند.'))
    bump()
  }

  return (
    <AppleCard
      title="نقش‌ها و دسترسی‌ها"
      subtitle="تعریف نقش‌ها و دسترسی‌های فروش مویرگی (کوپا گستر) و نقش‌های مشترک"
      badge={`${fa(kgRoles.length)} نقش`}
      action={
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
            onClick={() => open(null)}
          >
            نقش جدید
          </button>
          <button
            type="button"
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
            }`}
            onClick={seed}
            disabled={act.busy}
          >
            ساخت نقش‌های پیش‌فرض
          </button>
        </div>
      }
    >
      <Msg msg={act.msg} />

      {form && (
        <form className={`mb-6 p-5 rounded-2xl border space-y-4 ${
          isDark ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15' : 'bg-[#F5F5F7] border-black/[0.05]'
        }`} onSubmit={submit}>
          <h3 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{form.id == null ? 'نقش جدید' : `ویرایش «${form.name}»`}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نام نقش</label>
              <input
                value={form.name}
                onChange={(e) => {
                  const nextName = e.target.value
                  const wasShared = isSharedRoleName(form.name)
                  const nowShared = isSharedRoleName(nextName)
                  if (!form.is_admin && nowShared && !wasShared) {
                    set({ name: nextName, cores: allCoreKeys.length ? allCoreKeys : ['kg', 'ch'] })
                  } else if (!form.is_admin && !nowShared && wasShared) {
                    set({ name: nextName, cores: ['kg'] })
                  } else {
                    set({ name: nextName })
                  }
                }}
                required
                minLength={2}
                maxLength={60}
                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              />
            </div>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>توضیح</label>
              <input
                value={form.description}
                onChange={(e) => set({ description: e.target.value })}
                maxLength={300}
                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              />
            </div>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>دامنهٔ داده</label>
              <select
                value={form.scope_mode}
                onChange={(e) => set({ scope_mode: e.target.value })}
                disabled={locked}
                className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                  isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                }`}
              >
                {(options.scope_modes ?? ['all', 'branch', 'supervisor']).map((m) => <option key={m} value={m}>{SCOPE_LABEL[m] ?? m}</option>)}
              </select>
            </div>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>سیاست ثبت و ورود با چهره</label>
              <div
                className={`w-full border rounded-xl px-3 py-2 text-xs font-bold ${
                  isDark
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                الزامی (اجباری برای همهٔ نقش‌ها — به‌جز ادمین اصلی)
              </div>
            </div>
          </div>
          {locked && <p className="text-xs text-amber-700">دامنهٔ داده تا وقتی نقش به کاربری داده شده تغییر نمی‌کند ({fa(form.user_count)} کاربر).</p>}

          <RolePermissionsTree form={form} set={set} options={options} coreMode="kg" />

          <div className={`p-4 rounded-xl border space-y-2 ${
            isDark ? 'bg-white/[0.02] border-white/10' : 'bg-white border-black/[0.05]'
          }`}>
            <span className={`text-xs font-bold block mb-2 ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>هسته‌های مجاز</span>
            {form.is_admin ? (
              <p className={`text-xs ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                نقش مدیر به همهٔ هسته‌ها ({Object.values(options.cores ?? {}).join('، ') || 'کوپا گستر، زنجیره‌ای'}) دسترسی کامل دارد.
              </p>
            ) : isSharedRoleName(form.name) ? (
              <div className="space-y-2">
                <p className={`text-xs ${isDark ? 'text-cyan-300' : 'text-cyan-800'}`}>
                  این نقش جزو نقش‌های مشترک سامانه است و می‌تواند در هر دو هستهٔ کوپا گستر (مویرگی) و زنجیره‌ای فعال باشد.
                </p>
                <Checks items={coreItems} value={form.cores} onChange={(v) => set({ cores: v })} label="هسته‌های مجاز" />
              </div>
            ) : (
              <div className="space-y-1">
                <p className={`text-xs font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  هستهٔ مجاز: {options.cores?.kg ?? 'کوپا گستر'} (مویرگی)
                </p>
                <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                  فقط نقش‌های مدیرعامل، معاونت فروش و مدیر بیزینس دسترسی مشترک به زنجیره‌ای دارند. برای تعریف دسترسی زنجیره‌ای از زبانهٔ «دسترسی‌های زنجیره‌ای» استفاده کنید.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="role_admin_check"
              checked={form.is_admin}
              onChange={(e) => toggleAdmin(e.target.checked)}
              className="rounded"
            />
            <label htmlFor="role_admin_check" className={`text-xs font-medium ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>
              دسترسی مدیریت (همهٔ صفحات، سلامت داده، کاربران، نقش‌ها، گزارش رویدادها و به‌روزرسانی داده)
            </label>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
              disabled={act.busy}
            >
              {form.id == null ? 'ایجاد نقش' : 'ذخیره'}
            </button>
            <button
              type="button"
              className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
              }`}
              onClick={() => { setForm(null); act.setMsg(null) }}
            >
              انصراف
            </button>
          </div>
        </form>
      )}

      {kgRoles.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                <th className="py-3 px-3 font-semibold">نقش</th>
                <th className="py-3 px-3 font-semibold">صفحه‌ها</th>
                <th className="py-3 px-3 font-semibold">هسته‌ها</th>
                <th className="py-3 px-3 font-semibold">دامنهٔ داده</th>
                <th className="py-3 px-3 font-semibold">کاربران</th>
                <th className="py-3 px-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {kgRoles.map((r) => {
                const totalPagesCount = (options.pages ?? []).length
                const effectivePagesCount = r.is_admin ? totalPagesCount : r.pages.length
                const effectiveCores = r.is_admin ? Object.values(options.cores ?? {}).join('، ') : (r.cores.map((c) => options.cores?.[c] ?? c).join('، ') || '—')
                const effectiveScope = r.is_admin ? SCOPE_LABEL.all : (SCOPE_LABEL[r.scope_mode] ?? r.scope_mode)
                const sharedNonAdmin = !r.is_admin && isSharedRole(r)
                return (
                <tr key={r.id} className={`border-b transition-colors ${isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'}`}>
                  <td className="py-3 px-3">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{r.name}</span>
                      {r.is_admin && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-amber-500/20 text-amber-300' : 'bg-amber-500/15 text-amber-700'}`}>
                          مدیر
                        </span>
                      )}
                      {sharedNonAdmin && (
                        <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-medium leading-5 ${isDark ? 'bg-cyan-500/20 text-cyan-300' : 'bg-cyan-50 text-cyan-800'}`}>
                          مشترک (مویرگی + زنجیره‌ای)
                        </span>
                      )}
                      <PasskeyPolicyBadge policy={r.passkey_policy} isDark={isDark} />
                    </div>
                    {r.description && <small className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{r.description}</small>}
                  </td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`} title={r.is_admin ? 'دسترسی کامل به همهٔ صفحات' : r.pages.map((p) => PAGE_LABEL[p] ?? p).join('، ')}>
                    {fa(effectivePagesCount)} از {fa(totalPagesCount)}
                  </td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>{effectiveCores}</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{effectiveScope}</td>
                  <td className={`py-3 px-3 tabular-nums font-semibold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(r.user_count)}</td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#1D1D1F]'}`}
                        onClick={() => open(r)}
                      >
                        ویرایش
                      </button>
                      <button
                        type="button"
                        className={`px-3 py-1 rounded-lg text-xs font-semibold disabled:opacity-40 transition-colors cursor-pointer ${isDark ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700'}`}
                        onClick={() => remove(r)}
                        disabled={act.busy || r.user_count > 0}
                        title={r.user_count > 0 ? 'نقشی که به کاربر داده شده حذف نمی‌شود' : undefined}
                      >
                        حذف
                      </button>
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <div className="text-center py-10 text-xs text-[#86868B]">هنوز نقشی ساخته نشده است. با «ساخت نقش‌های پیش‌فرض» می‌توانید شروع کنید.</div>}
    </AppleCard>
  )
}

const VALID_ADMIN_TABS = new Set(['users', 'online', 'security', 'passkey_otp', 'widgets', 'roles', 'chain', 'audit', 'alerts', 'tour'])

export default function AdminPage({ initialTab = '' }) {
  const { isDark } = useAppearance()
  const [tab, setTab] = useState(VALID_ADMIN_TABS.has(initialTab) ? initialTab : 'users')
  useEffect(() => {
    if (VALID_ADMIN_TABS.has(initialTab)) setTab(initialTab)
  }, [initialTab])
  const [ver, setVer] = useState(0)
  const bump = () => setVer((n) => n + 1)
  const options = useApi('/admin/options', {})
  const roles = useApi('/admin/roles', { v: ver })
  const failed = options.error || roles.error
  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-6">
      {/* Apple Tabs Bar (Single-row horizontal scroll on mobile, wrapped on desktop) */}
      <div data-tour="admin-tabs" className={`apple-card rounded-2xl sm:rounded-3xl border p-2 sm:p-3 flex items-center justify-between gap-3 transition-colors ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15 text-[#F5F5F7] shadow-[0_4px_20px_rgba(0,0,0,0.3)]'
          : 'bg-white border-black/[0.04] text-[#1D1D1F] shadow-[0_4px_20px_rgb(0,0,0,0.03)]'
      }`}>
        <div
          aria-label="بخش‌های مدیریت سامانه"
          className={`flex items-center gap-1 p-1 rounded-2xl flex-nowrap lg:flex-wrap overflow-x-auto max-w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${isDark ? 'bg-white/[0.06]' : 'bg-[#E8E8ED]/80'}`}
        >
          {[
            ['users', 'کاربران', Users],
            ['online', 'کاربران آنلاین', Activity],
            ['security', 'امنیت IP و دستگاه‌ها', Shield],
            ['passkey_otp', 'درخواست‌های OTP اضطراری', ScanFace],
            ['alerts', 'اعلان‌های ورود', Bell],
            ['widgets', 'توکن‌های ویجت', Smartphone],
            ['roles', 'نقش‌ها و دسترسی‌ها', KeyRound],
            ['chain', 'دسترسی‌های زنجیره‌ای', Store],
            ['audit', 'گزارش رویدادها', History],
            ['tour', 'تور آموزشی', Compass],
          ].map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              aria-pressed={tab === k}
              onClick={(e) => {
                setTab(k)
                e.currentTarget.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' })
              }}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === k
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-500/25'
                  : isDark
                  ? 'text-slate-300 hover:text-white hover:bg-white/10'
                  : 'text-[#1D1D1F] hover:bg-black/[0.05]'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <span className={`hidden lg:inline text-xs font-medium px-2 shrink-0 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>مدیریت امنیت و کاربران سامانه</span>
      </div>

      {failed && <div className="banner err" role="alert">دریافت اطلاعات مدیریت ناموفق بود: {failed}</div>}
      <div data-tour="admin-content">
        <Suspense fallback={adminTabFallback}>
        {tab === 'online' && <OnlineTab />}
        {tab === 'security' && <NetworkSecurityTab />}
        {tab === 'passkey_otp' && <EmergencyOtpRequestsTab />}
        {tab === 'alerts' && <LoginAlertsTab />}
        {tab === 'widgets' && <WidgetTokensTab />}
        {tab === 'audit' && <AuditTab />}
        {tab === 'tour' && <TourStatsTab />}
        {tab !== 'audit' && tab !== 'online' && tab !== 'security' && tab !== 'passkey_otp' && tab !== 'alerts' && tab !== 'widgets' && tab !== 'tour' && !failed && (!options.data || !roles.data) && <div className="banner">در حال بارگذاری…</div>}
        {tab === 'users' && options.data && roles.data && <UsersTab options={options.data} roles={roles.data} ver={ver} bump={bump} />}
        {tab === 'roles' && options.data && roles.data && <RolesTab options={options.data} roles={roles.data} bump={bump} />}
        {tab === 'chain' && options.data && roles.data && <ChainAccessTab options={options.data} roles={roles.data} ver={ver} bump={bump} />}
        </Suspense>
      </div>
    </div>
  )
}
