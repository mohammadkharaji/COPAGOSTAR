import { useMemo, useState } from 'react'
import { KeyRound, ShieldCheck, Store, UserPlus, Users } from 'lucide-react'
import { adminDeleteAllUserFaces, adminDeleteAllUserPasskeys, send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { AppleCard } from '../ui'
import { confirmDialog } from '../components/ConfirmDialog'
import { Msg, useAction } from './AdminActivityTabs'
import {
  PASSKEY_POLICY_LABELS,
  PasskeyPolicyBadge,
  UserPasskeyModal,
  isBypassActive,
} from './AdminPasskeyTools'
import ResetPasswordModal from './ResetPasswordModal'
import {
  CHAIN_SCOPE_HINT,
  CHAIN_SCOPE_LABEL,
  PAGE_LABEL,
  RolePermissionsTree,
  ScopePicker,
  isChainOnlyRole,
  isChainOnlyUser,
  isSharedRole,
} from './rbacUi'

const NEW_CHAIN_ROLE = {
  id: null,
  name: '',
  description: '',
  pages: [],
  scope_mode: 'all',
  passkey_policy: 'required',
  user_count: 0,
  original_mode: 'all',
}

const NEW_CHAIN_USER = {
  id: null,
  username: '',
  display_name: '',
  email: '',
  password: '',
  role_id: '',
  is_active: true,
  ip_exempt: false,
  branches: [],
  supervisors: [],
  offices: [],
}

export default function ChainAccessTab({ options, roles, ver, bump }) {
  const { isDark } = useAppearance()
  const users = useApi('/admin/users', { v: ver })
  const roleAct = useAction()
  const userAct = useAction()

  const [roleForm, setRoleForm] = useState(null)
  const [userForm, setUserForm] = useState(null)
  const [passkeyUser, setPasskeyUser] = useState(null)
  const [resetPwUser, setResetPwUser] = useState(null)
  const [createdCreds, setCreatedCreds] = useState(null)
  const [q, setQ] = useState('')

  const chainRoles = useMemo(() => roles.filter(isChainOnlyRole), [roles])
  const sharedRoles = useMemo(() => roles.filter(isSharedRole), [roles])
  const roleOf = (id) => roles.find((r) => r.id === Number(id))

  const chainScopeModes = options.chain_scope_modes ?? ['all', 'branch', 'supervisor']
  const adminOnlySet = useMemo(() => new Set(options.admin_only_pages ?? ['health']), [options.admin_only_pages])
  const kgOnlySet = useMemo(() => new Set(options.kg_only_pages ?? ['club_b2b', 'club_visitor', 'visitor']), [options.kg_only_pages])
  const chainEligiblePages = useMemo(
    () => (options.pages ?? []).filter((p) => !adminOnlySet.has(p) && !kgOnlySet.has(p)),
    [options.pages, adminOnlySet, kgOnlySet],
  )
  const chainOptions = useMemo(
    () => ({
      branches: options.scopes_by_core?.ch?.branches ?? [],
      supervisors: options.scopes_by_core?.ch?.supervisors ?? [],
      offices: [],
    }),
    [options.scopes_by_core],
  )

  const setRole = (patch) => setRoleForm((f) => ({ ...f, ...patch }))
  const lockedRole = Boolean(roleForm && roleForm.id != null && roleForm.user_count > 0)

  const openRole = (r) => {
    roleAct.setMsg(null)
    setRoleForm(
      r
        ? {
            id: r.id,
            name: r.name,
            description: r.description ?? '',
            pages: r.pages ?? [],
            scope_mode: chainScopeModes.includes(r.scope_mode) ? r.scope_mode : 'all',
            passkey_policy: 'required',
            user_count: r.user_count ?? 0,
            original_mode: r.scope_mode,
          }
        : { ...NEW_CHAIN_ROLE },
    )
  }

  const submitRole = async (e) => {
    e.preventDefault()
    const f = roleForm
    const body = {
      name: f.name.trim(),
      description: f.description.trim(),
      pages: f.pages,
      cores: ['ch'],
      is_admin: false,
      passkey_policy: 'required',
    }
    if (f.id == null || f.scope_mode !== f.original_mode) body.scope_mode = f.scope_mode
    const ok = await roleAct.run(
      () => (f.id == null ? send('POST', '/admin/roles', body) : send('PATCH', `/admin/roles/${f.id}`, body)),
      f.id == null ? 'نقش زنجیره‌ای ایجاد شد.' : 'نقش زنجیره‌ای ذخیره شد.',
    )
    bump()
    if (ok) setRoleForm(null)
  }

  const removeRole = async (r) => {
    if (!await confirmDialog({ title: 'حذف نقش زنجیره‌ای', message: `نقش زنجیره‌ای «${r.name}» حذف شود؟`, confirmLabel: 'حذف نقش' })) return
    await roleAct.run(() => send('DELETE', `/admin/roles/${r.id}`), `نقش «${r.name}» حذف شد.`)
    bump()
  }

  const seedChainRoles = async () => {
    await roleAct.run(
      () => send('POST', '/admin/roles/defaults?core=ch'),
      (r) => (r.created?.length ? `نقش‌های زنجیره‌ای ساخته‌شده: ${r.created.join('، ')}` : 'همهٔ نقش‌های پیش‌فرض زنجیره‌ای از قبل وجود دارند.'),
    )
    bump()
  }

  const userMode = roleOf(userForm?.role_id)?.scope_mode ?? ''
  const setUser = (patch) => setUserForm((f) => ({ ...f, ...patch }))
  const changeUserRole = (id) => {
    const next = roleOf(id)?.scope_mode ?? ''
    setUserForm((f) => ({ ...f, role_id: id, ...(next !== userMode ? { branches: [], supervisors: [], offices: [] } : {}) }))
  }

  const openUser = (u) => {
    userAct.setMsg(null)
    setUserForm(
      u
        ? {
            id: u.id,
            username: u.username,
            display_name: u.display_name ?? '',
            email: u.email ?? '',
            password: '',
            role_id: String(u.role_id),
            is_active: u.is_active,
            ip_exempt: Boolean(u.ip_exempt),
            branches: u.branches ?? [],
            supervisors: u.supervisors ?? [],
            offices: [],
          }
        : { ...NEW_CHAIN_USER },
    )
  }

  const submitUser = async (e) => {
    e.preventDefault()
    const f = userForm
    const body = {
      display_name: f.display_name.trim(),
      email: (f.email ?? '').trim().toLowerCase(),
      role_id: Number(f.role_id),
      is_active: f.is_active,
      ip_exempt: Boolean(f.ip_exempt),
      branches: userMode === 'branch' ? f.branches : [],
      supervisors: userMode === 'supervisor' ? f.supervisors : [],
      offices: [],
      trade_supervisors: [],
      business_managers: [],
    }
    setCreatedCreds(null)
    const ok = await userAct.run(async () => {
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
        return `کاربر زنجیره‌ای ایجاد شد؛ رمز تصادفی و ایمیل خوش‌آمدگویی (همراه با لینک سامانه) به ${body.email} ارسال شد.`
      }
      if (res?.welcome_email_status === 'skipped_not_configured') {
        return 'کاربر زنجیره‌ای با رمز تصادفی ایجاد شد (سرور ایمیل پیکربندی نشده؛ رمز اولیه را از کادر زیر کپی کنید).'
      }
      return 'کاربر زنجیره‌ای با رمز تصادفی ایجاد شد (ایمیلی ثبت نشده؛ رمز اولیه را از کادر زیر کپی کنید).'
    })
    bump()
    if (ok) setUserForm(null)
  }

  const deactivateUser = async (u) => {
    if (!await confirmDialog({ title: 'غیرفعال‌سازی کاربر', message: `کاربر «${u.username}» غیرفعال شود؟ نشست‌های باز او بسته می‌شود.`, confirmLabel: 'غیرفعال‌سازی' })) return
    await userAct.run(() => send('POST', `/admin/users/${u.id}/deactivate`), `کاربر «${u.username}» غیرفعال شد.`)
    bump()
  }

  const reactivateUser = async (u) => {
    await userAct.run(() => send('PATCH', `/admin/users/${u.id}`, { is_active: true }), `کاربر «${u.username}» دوباره فعال شد.`)
    bump()
  }

  const removeUser = async (u) => {
    if (!await confirmDialog({ title: 'حذف دائمی کاربر', message: `کاربر «${u.username}» برای همیشه حذف شود؟ این کار برگشت‌پذیر نیست و نشست‌ها و توکن‌های ویجت او هم پاک می‌شوند.`, confirmLabel: 'حذف دائمی' })) return
    await userAct.run(() => send('DELETE', `/admin/users/${u.id}`), `کاربر «${u.username}» حذف شد.`)
    bump()
  }

  const revokeAllUserPasskeys = async (u) => {
    if (!await confirmDialog({ title: 'حذف همهٔ کلیدهای عبور', message: `همهٔ ${fa(u.passkey_count)} کلید عبور (Passkey) کاربر «${u.username}» حذف شود؟`, confirmLabel: 'حذف همه' })) return
    await userAct.run(() => adminDeleteAllUserPasskeys(u.id), `همهٔ کلیدهای عبور «${u.username}» حذف شد.`)
    bump()
  }

  const revokeAllUserFaces = async (u) => {
    if (!await confirmDialog({ title: 'حذف همهٔ چهره‌ها', message: `همهٔ ${fa(u.face_count)} چهره ثبت‌شده کاربر «${u.username}» حذف شود؟`, confirmLabel: 'حذف همه' })) return
    await userAct.run(() => adminDeleteAllUserFaces(u.id), `همهٔ چهره‌های ثبت‌شده «${u.username}» حذف شد.`)
    bump()
  }

  const needle = q.trim().toLowerCase()
  const chainUsers = useMemo(
    () => (users.data ?? []).filter((u) => isChainOnlyUser(u, roleOf)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [users.data, roles],
  )
  const filteredUsers = chainUsers.filter(
    (u) => !needle || `${u.username} ${u.display_name ?? ''} ${u.role}`.toLowerCase().includes(needle),
  )

  const scopeText = (u) =>
    u.scope_mode === 'all'
      ? 'همهٔ داده‌های زنجیره‌ای'
      : u.scope_mode === 'branch'
      ? `${fa(u.branches.length)} واحد/شعبه`
      : u.scope_mode === 'supervisor'
      ? `${fa(u.supervisors.length)} سرپرست`
      : '—'
  const emptyScope = (u) =>
    (u.scope_mode === 'branch' && !u.branches.length) || (u.scope_mode === 'supervisor' && !u.supervisors.length)

  return (
    <div className="space-y-6">
      {/* Shared Roles Read-Only Banner */}
      <AppleCard
        title="دسترسی‌های مشترک (مویرگی و زنجیره‌ای)"
        subtitle="فقط مدیرعامل، معاونت فروش، مدیر و دستیار بیزینس و مدیران سامانه به هر دو هستهٔ کوپا گستر (مویرگی) و زنجیره‌ای دسترسی مشترک دارند؛ سایر دسترسی‌های زنجیره‌ای باید در این بخش به‌صورت مستقل تعریف شوند."
        badge={`${fa(sharedRoles.length)} نقش مشترک`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {sharedRoles.length ? (
            sharedRoles.map((r) => (
              <div
                key={r.id}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs border ${
                  isDark ? 'bg-cyan-500/10 border-cyan-500/25 text-cyan-200' : 'bg-cyan-50 border-cyan-200 text-cyan-900'
                }`}
              >
                <ShieldCheck size={14} className="shrink-0" />
                <span className="font-bold">{r.name}</span>
                <span className={`text-xs ${isDark ? 'text-cyan-300/80' : 'text-cyan-700'}`}>({fa(r.user_count)} کاربر)</span>
              </div>
            ))
          ) : (
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
              هنوز نقش مشترکی ساخته نشده است؛ می‌توانید از زبانهٔ «نقش‌ها و دسترسی‌ها» نقش‌های پیش‌فرض را ایجاد کنید.
            </p>
          )}
        </div>
      </AppleCard>

      {/* Chain Roles Card */}
      <AppleCard
        title="نقش‌های فروش زنجیره‌ای"
        subtitle="تعریف نقش‌ها و منوهای اختصاصی هستهٔ زنجیره‌ای (بدون باشگاه‌ها و پروفایل ویزیتور)"
        badge={`${fa(chainRoles.length)} نقش`}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
              onClick={() => openRole(null)}
            >
              <KeyRound size={14} />
              <span>نقش زنجیره‌ای جدید</span>
            </button>
            <button
              type="button"
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
              }`}
              onClick={seedChainRoles}
              disabled={roleAct.busy}
            >
              ساخت نقش‌های پیش‌فرض زنجیره‌ای
            </button>
          </div>
        }
      >
        <Msg msg={roleAct.msg} />

        {roleForm && (
          <form
            className={`mb-6 p-5 rounded-2xl border space-y-4 ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15' : 'bg-[#F5F5F7] border-black/[0.05]'
            }`}
            onSubmit={submitRole}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>
                {roleForm.id == null ? 'نقش زنجیره‌ای جدید' : `ویرایش «${roleForm.name}»`}
              </h3>
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                isDark ? 'bg-violet-500/15 text-violet-300 border border-violet-500/25' : 'bg-violet-50 text-violet-800 border border-violet-200'
              }`}>
                <Store size={13} />
                <span>هسته: زنجیره‌ای (مستقل از مویرگی)</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نام نقش زنجیره‌ای</label>
                <input
                  value={roleForm.name}
                  onChange={(e) => setRole({ name: e.target.value })}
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
                  value={roleForm.description}
                  onChange={(e) => setRole({ description: e.target.value })}
                  maxLength={300}
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                    isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>دامنهٔ دادهٔ زنجیره‌ای</label>
                <select
                  value={roleForm.scope_mode}
                  onChange={(e) => setRole({ scope_mode: e.target.value })}
                  disabled={lockedRole}
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                    isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                  }`}
                >
                  {chainScopeModes.map((m) => (
                    <option key={m} value={m}>
                      {CHAIN_SCOPE_LABEL[m] ?? m}
                    </option>
                  ))}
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

            {lockedRole && (
              <p className="text-xs text-amber-700">
                دامنهٔ داده تا وقتی نقش به کاربری داده شده تغییر نمی‌کند ({fa(roleForm.user_count)} کاربر).
              </p>
            )}

            <RolePermissionsTree form={roleForm} set={setRole} options={options} coreMode="ch" />

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
                disabled={roleAct.busy}
              >
                {roleForm.id == null ? 'ایجاد نقش زنجیره‌ای' : 'ذخیره'}
              </button>
              <button
                type="button"
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
                }`}
                onClick={() => { setRoleForm(null); roleAct.setMsg(null) }}
              >
                انصراف
              </button>
            </div>
          </form>
        )}

        {chainRoles.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                  <th className="py-3 px-3 font-semibold">نقش زنجیره‌ای</th>
                  <th className="py-3 px-3 font-semibold">صفحه‌ها</th>
                  <th className="py-3 px-3 font-semibold">دامنهٔ داده</th>
                  <th className="py-3 px-3 font-semibold">کاربران</th>
                  <th className="py-3 px-3 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {chainRoles.map((r) => (
                  <tr key={r.id} className={`border-b transition-colors ${isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'}`}>
                    <td className="py-3 px-3">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{r.name}</span>
                        <PasskeyPolicyBadge policy={r.passkey_policy} isDark={isDark} />
                      </div>
                      {r.description && <small className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{r.description}</small>}
                    </td>
                    <td
                      className={`py-3 px-3 ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}
                      title={r.pages.map((p) => PAGE_LABEL[p] ?? p).join('، ')}
                    >
                      {fa(r.pages.length)} از {fa(chainEligiblePages.length || r.pages.length)}
                    </td>
                    <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                      {CHAIN_SCOPE_LABEL[r.scope_mode] ?? r.scope_mode}
                    </td>
                    <td className={`py-3 px-3 tabular-nums font-semibold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(r.user_count)}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#1D1D1F]'}`}
                          onClick={() => openRole(r)}
                        >
                          ویرایش
                        </button>
                        <button
                          type="button"
                          className={`px-3 py-1 rounded-lg text-xs font-semibold disabled:opacity-40 transition-colors cursor-pointer ${isDark ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700'}`}
                          onClick={() => removeRole(r)}
                          disabled={roleAct.busy || r.user_count > 0}
                          title={r.user_count > 0 ? 'نقشی که به کاربر داده شده حذف نمی‌شود' : undefined}
                        >
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-10 text-xs text-[#86868B]">
            هنوز نقشی برای فروش زنجیره‌ای ساخته نشده است. با «ساخت نقش‌های پیش‌فرض زنجیره‌ای» یا «نقش زنجیره‌ای جدید» شروع کنید.
          </div>
        )}
      </AppleCard>

      {/* Chain Users Card */}
      <AppleCard
        title="کاربران فروش زنجیره‌ای"
        subtitle="مدیریت حساب‌های اختصاصی واحد زنجیره‌ای و محدودهٔ دسترسی آن‌ها"
        badge={users.data ? `${fa(chainUsers.length)} کاربر` : 'در حال بارگذاری'}
        action={
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 active:scale-95 transition-[background-color,border-color,color,transform,opacity] cursor-pointer disabled:opacity-50"
            onClick={() => openUser(null)}
            disabled={!chainRoles.length}
          >
            <UserPlus size={15} />
            <span>کاربر زنجیره‌ای جدید</span>
          </button>
        }
      >
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div className="relative w-72">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجوی کاربر یا نقش زنجیره‌ای…"
              className={`w-full border rounded-xl px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                isDark ? 'bg-white/5 border-white/10 text-slate-100 placeholder-slate-500' : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
              }`}
            />
          </div>
        </div>

        {!chainRoles.length && (
          <div className="text-xs text-amber-800 bg-amber-500/10 p-3 rounded-xl mb-4" role="status">
            برای ساخت کاربر زنجیره‌ای ابتدا در بخش بالا یک نقش زنجیره‌ای بسازید.
          </div>
        )}
        <Msg msg={userAct.msg} />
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

        {userForm && (
          <form
            className={`mb-6 p-5 rounded-2xl border space-y-4 ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15' : 'bg-[#F5F5F7] border-black/[0.05]'
            }`}
            onSubmit={submitUser}
          >
            <h3 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>
              {userForm.id == null ? 'کاربر زنجیره‌ای جدید' : `ویرایش «${userForm.username}»`}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نام کاربری</label>
                <input
                  dir="ltr"
                  value={userForm.username}
                  onChange={(e) => setUser({ username: e.target.value })}
                  required={userForm.id == null}
                  disabled={userForm.id != null}
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                    isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نام نمایشی</label>
                <input
                  value={userForm.display_name}
                  onChange={(e) => setUser({ display_name: e.target.value })}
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
                  value={userForm.email ?? ''}
                  onChange={(e) => setUser({ email: e.target.value })}
                  maxLength={160}
                  placeholder="name@amadehlaziz.com"
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                    isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                  }`}
                />
              </div>
              <div>
                <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                  {userForm.id == null ? 'رمز عبور اولیه' : 'رمز عبور جدید (اختیاری)'}
                </label>
                {userForm.id == null ? (
                  <div className={`w-full border rounded-xl px-3 py-2 text-[11px] leading-relaxed ${
                    isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}>
                    تولید خودکار رمز تصادفی امن + ارسال به ایمیل
                  </div>
                ) : (
                  <input
                    type="password"
                    dir="ltr"
                    value={userForm.password}
                    onChange={(e) => setUser({ password: e.target.value })}
                    minLength={8}
                    className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                      isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                    }`}
                  />
                )}
              </div>
              <div>
                <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نقش زنجیره‌ای</label>
                <select
                  value={userForm.role_id}
                  onChange={(e) => changeUserRole(e.target.value)}
                  required
                  className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                    isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
                  }`}
                >
                  <option value="">انتخاب نقش زنجیره‌ای…</option>
                  {chainRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-6 flex-wrap pt-1">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="chain_user_active_check"
                  checked={userForm.is_active}
                  onChange={(e) => setUser({ is_active: e.target.checked })}
                  className="rounded"
                />
                <label htmlFor="chain_user_active_check" className={`text-xs font-medium ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>
                  حساب فعال
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="chain_user_ip_exempt_check"
                  checked={Boolean(userForm.ip_exempt)}
                  onChange={(e) => setUser({ ip_exempt: e.target.checked })}
                  className="rounded"
                />
                <label htmlFor="chain_user_ip_exempt_check" className={`text-xs font-medium ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>
                  دسترسی از هر IP (معاف از محدودیت رنج IP)
                </label>
              </div>
            </div>

            <div className={`p-4 rounded-xl border space-y-2 ${isDark ? 'bg-white/[0.02] border-white/10' : 'bg-white border-black/[0.05]'}`}>
              <span className={`text-xs font-bold block ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>
                دامنهٔ دادهٔ زنجیره‌ای{userMode ? ` · ${CHAIN_SCOPE_LABEL[userMode] ?? userMode}` : ''}
              </span>
              <ScopePicker
                key={userMode}
                mode={userMode}
                options={chainOptions}
                branches={userForm.branches}
                supervisors={userForm.supervisors}
                offices={[]}
                onBranches={(v) => setUser({ branches: v })}
                onSupervisors={(v) => setUser({ supervisors: v })}
                onOffices={() => {}}
                scopeHints={CHAIN_SCOPE_HINT}
                branchNoun="واحد/شعبه"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
                disabled={userAct.busy}
              >
                {userForm.id == null ? 'ایجاد کاربر زنجیره‌ای' : 'ذخیره تغییرات'}
              </button>
              <button
                type="button"
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
                }`}
                onClick={() => { setUserForm(null); userAct.setMsg(null) }}
              >
                انصراف
              </button>
            </div>
          </form>
        )}

        {users.error && <div className="banner err" role="alert">دریافت کاربران ناموفق بود.</div>}
        {users.loading && !users.data && <div className="banner">در حال بارگذاری…</div>}
        {users.data && (
          filteredUsers.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                    <th className="py-3 px-3 font-semibold">نام کاربری</th>
                    <th className="py-3 px-3 font-semibold">نام نمایشی</th>
                    <th className="py-3 px-3 font-semibold">نقش زنجیره‌ای</th>
                    <th className="py-3 px-3 font-semibold">دامنهٔ داده</th>
                    <th className="py-3 px-3 font-semibold">وضعیت</th>
                    <th className="py-3 px-3 font-semibold">عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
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
                          {u.ip_exempt && (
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
                        </div>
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
                            onClick={() => openUser(u)}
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
                              onClick={() => revokeAllUserFaces(u)}
                              disabled={userAct.busy}
                            >
                              حذف چهره
                            </button>
                          )}
                          {(u.passkey_count ?? 0) > 0 && (
                            <button
                              type="button"
                              className="px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
                              onClick={() => revokeAllUserPasskeys(u)}
                              disabled={userAct.busy}
                            >
                              حذف Passkey
                            </button>
                          )}
                          {u.is_active ? (
                            <button
                              type="button"
                              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700'}`}
                              onClick={() => deactivateUser(u)}
                              disabled={userAct.busy}
                            >
                              غیرفعال‌سازی
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300' : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700'}`}
                              onClick={() => reactivateUser(u)}
                              disabled={userAct.busy}
                            >
                              فعال‌سازی
                            </button>
                          )}
                          <button
                            type="button"
                            className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isDark ? 'bg-rose-500/25 hover:bg-rose-500/35 text-rose-200' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-800'}`}
                            onClick={() => removeUser(u)}
                            disabled={userAct.busy}
                          >
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-10 text-xs text-[#86868B]">
              {chainUsers.length ? 'کاربری با این جستجو پیدا نشد.' : 'هنوز کاربری برای فروش زنجیره‌ای ساخته نشده است.'}
            </div>
          )
        )}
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
    </div>
  )
}
