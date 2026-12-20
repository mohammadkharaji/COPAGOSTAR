import { useEffect, useState } from 'react'
import { Bell, Mail, Save, Send, ShieldAlert } from 'lucide-react'
import { send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { AppleCard } from '../ui'
import { DigestSchedulerCard } from '../components/Phase3Intelligence'
import SearchableEmailSelect from '../components/SearchableEmailSelect'
import { DigestReportsSection } from '../components/TierDigestCards'
import { Msg, useAction, when } from './AdminActivityTabs'

const BROWSER_NOTIF_KEY = 'sr_admin_browser_notif'

const DEFAULT_FORM = {
  in_app_enabled: true,
  in_app_mode: 'all',
  ignore_self_admin_in_app: false,
  email_enabled: false,
  email_transport: 'smtp',
  email_mode: 'sensitive',
  recipientsText: '',
  smtp_host: '',
  smtp_port: 587,
  smtp_security: 'starttls',
  smtp_user: '',
  smtp_password: '',
  clear_smtp_password: false,
  smtp_from: '',
  notify_on_admin_login: true,
  notify_on_new_device: true,
  notify_on_new_ip: true,
  notify_on_failed_lockout: true,
  notify_on_blocked: true,
}

export default function LoginAlertsTab() {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const cfg = useApi('/admin/login-alerts/config', { t: tick })
  const usersApi = useApi('/admin/users')
  const rolesApi = useApi('/admin/roles')
  const systemUsers = Array.isArray(usersApi.data) ? usersApi.data : []
  const systemRoles = Array.isArray(rolesApi.data) ? rolesApi.data : []
  const act = useAction()
  const [form, setForm] = useState(DEFAULT_FORM)
  const [browserNotif, setBrowserNotif] = useState(() => {
    try {
      return window.localStorage.getItem(BROWSER_NOTIF_KEY) === '1'
    } catch {
      return false
    }
  })
  const [notifPerm, setNotifPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'))

  useEffect(() => {
    const d = cfg.data
    if (!d) return
    setForm({
      in_app_enabled: Boolean(d.in_app_enabled),
      in_app_mode: d.in_app_mode || 'all',
      ignore_self_admin_in_app: Boolean(d.ignore_self_admin_in_app),
      email_enabled: Boolean(d.email_enabled),
      email_transport: d.email_transport || 'smtp',
      email_mode: d.email_mode || 'sensitive',
      recipientsText: (d.email_recipients || []).join(', '),
      smtp_host: d.smtp_host || '',
      smtp_port: d.smtp_port || 587,
      smtp_security: d.smtp_security || 'starttls',
      smtp_user: d.smtp_user || '',
      smtp_password: '',
      clear_smtp_password: false,
      smtp_from: d.smtp_from || '',
      notify_on_admin_login: Boolean(d.notify_on_admin_login),
      notify_on_new_device: Boolean(d.notify_on_new_device),
      notify_on_new_ip: Boolean(d.notify_on_new_ip),
      notify_on_failed_lockout: Boolean(d.notify_on_failed_lockout),
      notify_on_blocked: Boolean(d.notify_on_blocked),
    })
  }, [cfg.data])

  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }))
  const reload = () => setTick((n) => n + 1)

  const inputCls = `w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
    isDark
      ? 'bg-white/5 border-white/10 text-slate-100 placeholder-slate-500'
      : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
  }`

  const boxCls = `rounded-2xl p-4 border space-y-3 ${
    isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-black/[0.02] border-black/[0.06]'
  }`

  const toggleBrowserNotif = async () => {
    if (typeof Notification === 'undefined') return
    if (browserNotif) {
      setBrowserNotif(false)
      try { window.localStorage.setItem(BROWSER_NOTIF_KEY, '0') } catch { /* ignore */ }
      return
    }
    let perm = Notification.permission
    if (perm === 'default') {
      perm = await Notification.requestPermission()
      setNotifPerm(perm)
    }
    if (perm === 'granted') {
      setBrowserNotif(true)
      try { window.localStorage.setItem(BROWSER_NOTIF_KEY, '1') } catch { /* ignore */ }
    } else {
      setNotifPerm(perm)
    }
  }

  const buildPayload = () => {
    const recipients = form.recipientsText
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    return {
      in_app_enabled: form.in_app_enabled,
      in_app_mode: form.in_app_mode,
      ignore_self_admin_in_app: form.ignore_self_admin_in_app,
      email_enabled: form.email_enabled,
      email_transport: form.email_transport,
      email_mode: form.email_mode,
      email_recipients: recipients,
      smtp_host: form.smtp_host.trim(),
      smtp_port: Number(form.smtp_port) || 587,
      smtp_security: form.smtp_security,
      smtp_user: form.smtp_user.trim(),
      ...(form.smtp_password ? { smtp_password: form.smtp_password } : {}),
      clear_smtp_password: Boolean(form.clear_smtp_password),
      smtp_from: form.smtp_from.trim(),
      notify_on_admin_login: form.notify_on_admin_login,
      notify_on_new_device: form.notify_on_new_device,
      notify_on_new_ip: form.notify_on_new_ip,
      notify_on_failed_lockout: form.notify_on_failed_lockout,
      notify_on_blocked: form.notify_on_blocked,
    }
  }

  const save = async (e) => {
    e.preventDefault()
    const ok = await act.run(
      () => send('PUT', '/admin/login-alerts/config', buildPayload()),
      'تنظیمات اعلان‌های ورود و ایمیل با موفقیت ذخیره شد.'
    )
    if (ok) reload()
  }

  const sendTestEmail = async () => {
    const firstRecipient = form.recipientsText
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)[0] || null
    const ok = await act.run(
      async () => {
        await send('PUT', '/admin/login-alerts/config', buildPayload())
        const res = await send('POST', '/admin/login-alerts/test-email', { recipient: firstRecipient })
        if (!res?.ok) throw new Error(res?.message || 'ارسال ایمیل آزمایشی ناموفق بود')
        return res
      },
      (res) => res?.message || 'ایمیل آزمایشی ارسال شد.'
    )
    if (ok) reload()
    else reload()
  }

  const d = cfg.data
  const lastStatus = d?.last_email_status

  return (
    <>
    <AppleCard
      title="تنظیمات اعلان‌های ورود و ارسال ایمیل"
      subtitle="مدیریت زنگوله و اعلان لحظه‌ای داشبورد، اعلان مرورگر، قوانین تشخیص ورود حساس و تنظیمات سرور SMTP"
      badge={d?.email_enabled ? 'ایمیل فعال' : 'فقط داشبورد'}
    >
      <Msg msg={act.msg} />
      {cfg.error && <div className="banner err mb-4" role="alert">خطا در دریافت تنظیمات: {cfg.error}</div>}

      <form onSubmit={save} className="space-y-5">
        {/* Section 1: In-app & Browser */}
        <div className={boxCls}>
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <Bell size={15} className="text-emerald-500" />
            <span>۱. اعلان داخل داشبورد و مرورگر</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={form.in_app_enabled}
                onChange={(e) => set({ in_app_enabled: e.target.checked })}
                className="accent-emerald-600"
              />
              <span>نمایش اعلان لحظه‌ای (زنگوله و Toast)</span>
            </label>

            <div>
              <span className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>سطح نمایش در داشبورد</span>
              <select
                value={form.in_app_mode}
                onChange={(e) => set({ in_app_mode: e.target.value })}
                className={inputCls}
              >
                <option value="all">همهٔ ورودهای کاربران</option>
                <option value="sensitive">فقط ورودهای حساس و امنیتی</option>
              </select>
            </div>

            <label className="flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={form.ignore_self_admin_in_app}
                onChange={(e) => set({ ignore_self_admin_in_app: e.target.checked })}
                className="accent-emerald-600"
              />
              <span>نادیده‌گرفتن ورودهای خود من در داشبورد</span>
            </label>
          </div>

          <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className={isDark ? 'text-slate-300' : 'text-slate-700'}>
              <span>نوتیفیکیشن سیستم‌عامل / مرورگر (وقتی تب باز است): </span>
              <strong className="font-bold">
                {notifPerm === 'unsupported'
                  ? 'پشتیبانی نمی‌شود'
                  : notifPerm === 'denied'
                  ? 'مسدود در مرورگر'
                  : browserNotif && notifPerm === 'granted'
                  ? 'فعال'
                  : 'غیرفعال'}
              </strong>
            </div>
            {notifPerm !== 'unsupported' && (
              <button
                type="button"
                onClick={toggleBrowserNotif}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  browserNotif && notifPerm === 'granted'
                    ? 'bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {browserNotif && notifPerm === 'granted' ? 'غیرفعال‌کردن اعلان مرورگر' : 'فعال‌سازی اعلان مرورگر'}
              </button>
            )}
          </div>
        </div>

        {/* Section 2: Sensitivity Rules */}
        <div className={boxCls}>
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <ShieldAlert size={15} className="text-amber-500" />
            <span>۲. معیارهای «ورود حساس»</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {[
              ['notify_on_admin_login', 'ورود حساب ادمین یا نقش‌های سطح بالا'],
              ['notify_on_new_device', 'ورود از دستگاه جدید (device_id جدید)'],
              ['notify_on_new_ip', 'ورود از نشانی IP جدید'],
              ['notify_on_blocked', 'تلاش ورود مسدودشده (IP/دستگاه مسدود یا خارج از رنج)'],
              ['notify_on_failed_lockout', 'قفل‌شدن حساب پس از تلاش‌های ناموفق'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={Boolean(form[key])}
                  onChange={(e) => set({ [key]: e.target.checked })}
                  className="accent-emerald-600"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Section 3: Email Transport (Exchange EWS / SMTP) */}
        <div className={boxCls}>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <Mail size={15} className="text-blue-400" />
              <span>۳. ارسال ایمیل هشدار (Exchange / SMTP)</span>
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold">
              <input
                type="checkbox"
                checked={form.email_enabled}
                onChange={(e) => set({ email_enabled: e.target.checked })}
                className="accent-emerald-600"
              />
              <span>فعال‌سازی ارسال ایمیل</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>روش ارسال ایمیل</label>
              <select
                value={form.email_transport}
                onChange={(e) => set({ email_transport: e.target.value })}
                className={inputCls}
              >
                <option value="exchange_ews">Microsoft Exchange (HTTPS / پورت ۴۴۳ — پیشنهادی)</option>
                <option value="smtp">SMTP استاندارد (پورت ۵۸۷ / ۴۶۵)</option>
              </select>
            </div>
            <div>
              <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>حالت ارسال ایمیل</label>
              <select
                value={form.email_mode}
                onChange={(e) => set({ email_mode: e.target.value })}
                className={inputCls}
              >
                <option value="sensitive">فقط ورودهای حساس و امنیتی (پیشنهادی)</option>
                <option value="all">همهٔ ورودهای کاربران</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                ایمیل گیرندگان (انتخاب از کاربران بر اساس نقش، حداکثر ۱۰ مورد)
              </label>
              <SearchableEmailSelect
                multiple
                users={systemUsers}
                roles={systemRoles}
                values={form.recipientsText.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean)}
                onChange={(nextList) => set({ recipientsText: (nextList || []).slice(0, 10).join(', ') })}
                placeholder="انتخاب یا جستجوی ایمیل کاربران…"
                ariaLabel="ایمیل گیرندگان اعلان ورود"
              />
            </div>
          </div>

          {form.email_transport === 'exchange_ews' && (
            <div className={`px-3 py-2 rounded-xl text-[11px] border ${
              isDark ? 'bg-blue-500/10 border-blue-500/20 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}>
              اتصال از طریق HTTPS پورت ۴۴۳ (Exchange EWS / NTLM) انجام می‌شود و نیازی به باز بودن پورت ۵۸۷ نیست. در برخی سرورها به‌جای ایمیل کامل، نام کاربری دامنه (مثل <span dir="ltr" className="font-mono">DOMAIN\user</span>) لازم است.
            </div>
          )}

          <div className={`grid grid-cols-1 ${form.email_transport === 'exchange_ews' ? 'sm:grid-cols-1' : 'sm:grid-cols-2 lg:grid-cols-4'} gap-3 text-xs`}>
            <div>
              <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {form.email_transport === 'exchange_ews' ? 'سرور Exchange (Host یا URL)' : 'SMTP Host'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={form.smtp_host}
                onChange={(e) => set({ smtp_host: e.target.value })}
                placeholder={form.email_transport === 'exchange_ews' ? 'mail.amadehlaziz.com' : 'smtp.gmail.com یا mail.company.ir'}
                className={inputCls}
              />
            </div>
            {form.email_transport !== 'exchange_ews' && (
              <>
                <div>
                  <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>SMTP Port</label>
                  <input
                    type="number"
                    dir="ltr"
                    min={1}
                    max={65535}
                    value={form.smtp_port}
                    onChange={(e) => set({ smtp_port: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>رمزنگاری</label>
                  <select
                    value={form.smtp_security}
                    onChange={(e) => set({ smtp_security: e.target.value })}
                    className={inputCls}
                  >
                    <option value="starttls">STARTTLS (پورت ۵۸۷)</option>
                    <option value="ssl">SSL/TLS (پورت ۴۶۵)</option>
                    <option value="none">بدون رمزنگاری (پورت ۲۵)</option>
                  </select>
                </div>
                <div>
                  <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>نشانی فرستنده (From)</label>
                  <input
                    type="email"
                    dir="ltr"
                    value={form.smtp_from}
                    onChange={(e) => set({ smtp_from: e.target.value })}
                    placeholder="noreply@amadehlaziz.com"
                    className={inputCls}
                  />
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {form.email_transport === 'exchange_ews' ? 'نام کاربری Exchange (ایمیل یا DOMAIN\\user)' : 'نام کاربری SMTP'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={form.smtp_user}
                onChange={(e) => set({ smtp_user: e.target.value })}
                placeholder="user@amadehlaziz.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className={`block text-[11px] mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {form.email_transport === 'exchange_ews' ? 'رمز عبور Exchange' : 'رمز عبور SMTP'} {d?.smtp_password_configured ? `(${d.smtp_password_masked} ذخیره شده)` : ''}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  dir="ltr"
                  value={form.smtp_password}
                  onChange={(e) => set({ smtp_password: e.target.value, clear_smtp_password: false })}
                  placeholder={d?.smtp_password_configured ? 'برای حفظ رمز فعلی خالی بگذارید' : 'رمز عبور یا App Password'}
                  className={inputCls}
                />
                {d?.smtp_password_configured && (
                  <label className="flex items-center gap-1 shrink-0 text-[11px] cursor-pointer text-rose-400">
                    <input
                      type="checkbox"
                      checked={form.clear_smtp_password}
                      onChange={(e) => set({ clear_smtp_password: e.target.checked, smtp_password: '' })}
                      className="accent-rose-500"
                    />
                    <span>پاک</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          {lastStatus && (
            <div
              className={`px-3 py-2 rounded-xl text-[11px] border ${
                lastStatus.ok
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                  : 'bg-rose-500/10 border-rose-500/20 text-rose-400'
              }`}
            >
              آخرین وضعیت ارسال ایمیل ({when(lastStatus.at)}):{' '}
              {lastStatus.ok
                ? `موفق به ${lastStatus.recipient_count || 1} گیرنده`
                : `ناموفق — ${lastStatus.error || 'خطای ناشناخته'}`}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={act.busy}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm cursor-pointer disabled:opacity-50"
          >
            <Save size={14} />
            <span>ذخیره تنظیمات</span>
          </button>

          <button
            type="button"
            disabled={act.busy}
            onClick={sendTestEmail}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
              isDark
                ? 'bg-white/10 hover:bg-white/15 text-slate-100'
                : 'bg-black/[0.06] hover:bg-black/[0.1] text-[#1D1D1F]'
            }`}
          >
            <Send size={14} />
            <span>ذخیره و ارسال ایمیل آزمایشی</span>
          </button>
        </div>
      </form>
    </AppleCard>
    <div className="mt-5">
      <DigestReportsSection
        systemUsers={systemUsers}
        systemRoles={systemRoles}
        executiveCard={<DigestSchedulerCard systemUsers={systemUsers} systemRoles={systemRoles} />}
      />
    </div>
    </>
  )
}
