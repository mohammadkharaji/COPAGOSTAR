import { useState } from 'react'
import { Ban, CheckCircle2, Edit2, Plus, Shield, Trash2 } from 'lucide-react'
import { send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { AppleCard } from '../ui'
import { confirmDialog } from '../components/ConfirmDialog'
import { Msg, useAction, when } from './AdminActivityTabs'

const EMPTY_RANGE = { id: null, cidr: '', label: '', is_active: true }

export default function NetworkSecurityTab() {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const res = useApi('/admin/network-security', { t: tick })
  const act = useAction()
  const [rangeForm, setRangeForm] = useState(EMPTY_RANGE)
  const [blockForm, setBlockForm] = useState({ kind: 'ip', value: '', label: '' })

  const reload = () => setTick((n) => n + 1)
  const d = res.data

  const inputCls = `border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
    isDark
      ? 'bg-white/5 border-white/10 text-slate-100 placeholder-slate-500'
      : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
  }`

  const submitRange = async (e) => {
    e.preventDefault()
    const payload = {
      cidr: rangeForm.cidr.trim(),
      label: rangeForm.label.trim(),
      is_active: rangeForm.is_active,
    }
    const ok = rangeForm.id == null
      ? await act.run(() => send('POST', '/admin/allowed-ips', payload), 'رنج IP مجاز ثبت شد.')
      : await act.run(() => send('PATCH', `/admin/allowed-ips/${rangeForm.id}`, payload), 'رنج IP مجاز ویرایش شد.')
    if (ok) {
      setRangeForm(EMPTY_RANGE)
      reload()
    }
  }

  const toggleRange = async (r) => {
    const ok = await act.run(
      () => send('PATCH', `/admin/allowed-ips/${r.id}`, { is_active: !r.is_active }),
      r.is_active ? `رنج ${r.cidr} غیرفعال شد.` : `رنج ${r.cidr} فعال شد.`
    )
    if (ok) reload()
  }

  const removeRange = async (r) => {
    if (!await confirmDialog({ title: 'حذف رنج IP', message: `رنج IP «${r.cidr}» حذف شود؟`, confirmLabel: 'حذف رنج' })) return
    const ok = await act.run(() => send('DELETE', `/admin/allowed-ips/${r.id}`), `رنج ${r.cidr} حذف شد.`)
    if (ok) {
      if (rangeForm.id === r.id) setRangeForm(EMPTY_RANGE)
      reload()
    }
  }

  const submitBlock = async (e) => {
    e.preventDefault()
    const payload = {
      kind: blockForm.kind,
      value: blockForm.value.trim(),
      label: blockForm.label.trim(),
    }
    const ok = await act.run(
      () => send('POST', '/admin/blocked', payload),
      (r) => r?.revoked_sessions
        ? `مسدودیت ثبت شد و ${fa(r.revoked_sessions)} نشست فعال قطع گردید.`
        : 'مسدودیت ثبت شد.'
    )
    if (ok) {
      setBlockForm({ kind: blockForm.kind, value: '', label: '' })
      reload()
    }
  }

  const unblock = async (b) => {
    if (!await confirmDialog({ title: 'رفع مسدودیت', message: `مسدودیت «${b.value}» برداشته شود؟`, confirmLabel: 'رفع مسدودیت', tone: 'primary' })) return
    const ok = await act.run(() => send('DELETE', `/admin/blocked/${b.id}`), `مسدودیت ${b.value} برداشته شد.`)
    if (ok) reload()
  }

  const addMyIp = () => {
    if (!d?.your_ip || d.your_ip === 'unknown') return
    setRangeForm({ id: null, cidr: d.your_ip, label: 'IP فعلی مدیر', is_active: true })
  }

  return (
    <div className="space-y-6">
      <Msg msg={act.msg} />
      {res.error && <div className="banner err" role="alert">دریافت تنظیمات امنیت شبکه ناموفق بود.</div>}

      <AppleCard
        title="رنج‌های IP مجاز (IP Allowlist)"
        subtitle="تعریف، ویرایش و حذف محدوده‌های مجاز برای ورود و استفاده از داشبورد (CIDR، تک IP یا رنج خط‌تیره‌دار)"
        badge={d ? `${fa(d.allowed_ranges.filter((r) => r.is_active).length)} رنج فعال از ${fa(d.allowed_ranges.length)}` : 'در حال بارگذاری'}
        action={
          d?.your_ip && (
            <button
              type="button"
              onClick={addMyIp}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
              }`}
            >
              <Plus size={14} />
              <span>افزودن IP فعلی من (<span dir="ltr">{d.your_ip}</span>)</span>
            </button>
          )
        }
      >
        <div className={`flex items-center gap-2 mb-4 px-3.5 py-2.5 rounded-xl text-xs ${
          isDark ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300' : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
        }`}>
          <Shield size={15} className="shrink-0" />
          <span>
            صفحهٔ ورود برای همه باز است؛ در صورت فعال بودن حداقل یک رنج IP، کاربران عادی خارج از رنج هنگام ورود پیام «شما در محدوده مجاز استفاده از داشبورد نیستید» دریافت می‌کنند. مدیران سیستم و کاربران دارای تیک «دسترسی از هر IP» همیشه از هر IP مجاز هستند.
          </span>
        </div>

        <form onSubmit={submitRange} className="flex flex-wrap items-end gap-3 mb-5">
          <div className="flex flex-col gap-1 min-w-[210px] flex-1">
            <label className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>
              IP یا رنج مجاز
            </label>
            <input
              dir="ltr"
              required
              value={rangeForm.cidr}
              onChange={(e) => setRangeForm({ ...rangeForm, cidr: e.target.value })}
              placeholder="192.168.1.0/24 یا 10.0.0.1-10.0.0.50"
              className={inputCls}
            />
          </div>
          <div className="flex flex-col gap-1 min-w-[180px] flex-1">
            <label className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>
              عنوان / توضیح
            </label>
            <input
              value={rangeForm.label}
              onChange={(e) => setRangeForm({ ...rangeForm, label: e.target.value })}
              placeholder="مثلاً دفتر مرکزی یا VPN شرکت"
              className={inputCls}
            />
          </div>
          <label className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium cursor-pointer ${
            isDark ? 'bg-white/5 text-slate-200' : 'bg-[#F5F5F7] text-[#1D1D1F]'
          }`}>
            <input
              type="checkbox"
              checked={rangeForm.is_active}
              onChange={(e) => setRangeForm({ ...rangeForm, is_active: e.target.checked })}
            />
            <span>فعال</span>
          </label>
          <button
            type="submit"
            disabled={act.busy}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 cursor-pointer disabled:opacity-50"
          >
            {rangeForm.id == null ? 'افزودن رنج' : 'ذخیره ویرایش'}
          </button>
          {rangeForm.id != null && (
            <button
              type="button"
              onClick={() => setRangeForm(EMPTY_RANGE)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
              }`}
            >
              انصراف
            </button>
          )}
        </form>

        {d && (d.allowed_ranges.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                  <th className="py-3 px-3 font-semibold">رنج / IP</th>
                  <th className="py-3 px-3 font-semibold">عنوان</th>
                  <th className="py-3 px-3 font-semibold">وضعیت</th>
                  <th className="py-3 px-3 font-semibold">به‌روزرسانی</th>
                  <th className="py-3 px-3 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {d.allowed_ranges.map((r) => (
                  <tr key={r.id} className={`border-b transition-colors ${
                    isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'
                  }`}>
                    <td className={`py-3 px-3 font-mono font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`} dir="ltr">{r.cidr}</td>
                    <td className={`py-3 px-3 ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>{r.label || '—'}</td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleRange(r)}
                        disabled={act.busy}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold cursor-pointer ${
                          r.is_active
                            ? isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-500/15 text-emerald-700'
                            : isDark ? 'bg-white/10 text-slate-400' : 'bg-black/[0.06] text-[#86868B]'
                        }`}
                      >
                        <CheckCircle2 size={12} />
                        {r.is_active ? 'فعال' : 'غیرفعال'}
                      </button>
                    </td>
                    <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{when(r.updated_at)}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setRangeForm({ id: r.id, cidr: r.cidr, label: r.label, is_active: r.is_active })}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                            isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#1D1D1F]'
                          }`}
                        >
                          <Edit2 size={12} />
                          ویرایش
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRange(r)}
                          disabled={act.busy}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                            isDark ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300' : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-700'
                          }`}
                        >
                          <Trash2 size={12} />
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="text-center py-8 text-xs text-[#86868B]">هنوز هیچ رنج IP مجازی تعریف نشده است.</div>)}
      </AppleCard>

      <AppleCard
        title="IPها و دستگاه‌های مسدودشده (Blocklist)"
        subtitle="مسدود کردن فوری آدرس IP، رنج IP، شناسه دستگاه یا آدرس MAC و قطع نشست‌های فعال مرتبط"
        badge={d ? `${fa(d.blocked.length)} مورد مسدود` : 'در حال بارگذاری'}
      >
        <form onSubmit={submitBlock} className="flex flex-wrap items-end gap-3 mb-5">
          <div className="flex flex-col gap-1 min-w-[140px]">
            <label className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>
              نوع مسدودیت
            </label>
            <select
              value={blockForm.kind}
              onChange={(e) => setBlockForm({ ...blockForm, kind: e.target.value })}
              className={inputCls}
            >
              <option value="ip">آدرس یا رنج IP</option>
              <option value="device">دستگاه (MAC یا شناسه دستگاه)</option>
            </select>
          </div>
          <div className="flex flex-col gap-1 min-w-[210px] flex-1">
            <label className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>
              {blockForm.kind === 'ip' ? 'آدرس یا رنج IP' : 'MAC یا شناسه دستگاه'}
            </label>
            <input
              dir="ltr"
              required
              value={blockForm.value}
              onChange={(e) => setBlockForm({ ...blockForm, value: e.target.value })}
              placeholder={blockForm.kind === 'ip' ? '192.168.1.45 یا 10.0.0.0/24' : 'AA:BB:CC:DD:EE:FF یا device_id'}
              className={inputCls}
            />
          </div>
          <div className="flex flex-col gap-1 min-w-[180px] flex-1">
            <label className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>
              دلیل / توضیح
            </label>
            <input
              value={blockForm.label}
              onChange={(e) => setBlockForm({ ...blockForm, label: e.target.value })}
              placeholder="مثلاً دسترسی مشکوک"
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={act.busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/25 cursor-pointer disabled:opacity-50"
          >
            <Ban size={13} />
            <span>مسدود کردن</span>
          </button>
        </form>

        {d && (d.blocked.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                  <th className="py-3 px-3 font-semibold">نوع</th>
                  <th className="py-3 px-3 font-semibold">مقدار</th>
                  <th className="py-3 px-3 font-semibold">دلیل</th>
                  <th className="py-3 px-3 font-semibold">مسدودکننده</th>
                  <th className="py-3 px-3 font-semibold">زمان ثبت</th>
                  <th className="py-3 px-3 font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {d.blocked.map((b) => (
                  <tr key={b.id} className={`border-b transition-colors ${
                    isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'
                  }`}>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        isDark ? 'bg-rose-500/15 text-rose-300' : 'bg-rose-500/10 text-rose-700'
                      }`}>
                        {b.kind === 'ip' ? 'IP' : 'دستگاه'}
                      </span>
                    </td>
                    <td className={`py-3 px-3 font-mono font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`} dir="ltr">{b.value}</td>
                    <td className={`py-3 px-3 ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>{b.label || '—'}</td>
                    <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`} dir="ltr">{b.blocked_by || '—'}</td>
                    <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{when(b.created_at)}</td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => unblock(b)}
                        disabled={act.busy}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          isDark ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300' : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700'
                        }`}
                      >
                        رفع مسدودیت
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="text-center py-8 text-xs text-[#86868B]">هیچ IP یا دستگاه مسدودی وجود ندارد.</div>)}
      </AppleCard>
    </div>
  )
}
