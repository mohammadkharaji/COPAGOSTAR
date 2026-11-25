import { useState } from 'react'
import { Lock, Plus, Settings2, Trash2, Unlock, UserCog } from 'lucide-react'
import { postJson, send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa, faDigits } from '../format'

export default function EgmAdminPanel({ core = 'kg', kind = 'visitor' }) {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState('')
  const rules = useApi(`/club/${kind}/egm/rules`, { v: tick })
  const missions = useApi(`/club/${kind}/egm/missions`, { v: tick })
  const rewards = useApi(`/club/${kind}/egm/rewards`, { v: tick })
  const overrides = useApi('/admin/club/visitor/overrides', { core, v: tick }, kind === 'visitor')
  const plans = useApi('/club/visitor/plans', { core, v: tick }, kind === 'visitor')

  const [ruleForm, setRuleForm] = useState({
    name: '', event_type: kind === 'b2b' ? 'purchase_rial' : 'invoice_sale', xp_delta: '10', coin_delta: '5',
    multiplier: '1', daily_cap: '200', condition_json: '{}', anti_fraud_json: '{}',
  })
  const [ovForm, setOvForm] = useState({ visitor_code: '', grade: 'A', channel: 'عمده', custom_coverage_target: '' })
  const [snapForm, setSnapForm] = useState({ plan_id: '', month: '140508', reason: '' })

  const card = isDark
    ? 'bg-[#0B100E]/75 backdrop-blur-2xl border-emerald-500/15 text-slate-100'
    : 'bg-white/90 backdrop-blur-xl border-slate-200/80 text-slate-900'
  const input = isDark
    ? 'w-full bg-[#0F1412] border-white/15 text-slate-100 rounded-xl px-3 py-2 text-xs border focus:outline-none focus:ring-2 focus:ring-emerald-500/25'
    : 'w-full bg-white border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs border focus:outline-none focus:ring-2 focus:ring-emerald-500/25'
  const sub = isDark ? 'text-slate-400' : 'text-slate-500'
  const lbl = `block text-[11px] font-semibold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`
  const hint = `block text-[10px] mt-1 ${sub}`

  const createRule = async (e) => {
    e.preventDefault()
    setMsg('')
    try {
      const cond = JSON.parse(ruleForm.condition_json || '{}')
      const fraud = JSON.parse(ruleForm.anti_fraud_json || '{}')
      await postJson(`/club/${kind}/egm/rules`, {
        name: ruleForm.name,
        event_type: ruleForm.event_type,
        condition: cond,
        xp_delta: Number(ruleForm.xp_delta) || 0,
        coin_delta: Number(ruleForm.coin_delta) || 0,
        multiplier: Number(ruleForm.multiplier) || 1,
        daily_cap: ruleForm.daily_cap ? Number(ruleForm.daily_cap) : null,
        anti_fraud: fraud,
        active: true,
      })
      setRuleForm((f) => ({ ...f, name: '' }))
      setMsg('قانون رویدادمحور ذخیره شد.')
      setTick((n) => n + 1)
    } catch (err) {
      setMsg(err.message || 'خطا در فرمت JSON یا ذخیره قانون')
    }
  }

  const removeItem = async (itemKind, id) => {
    await send('DELETE', `/club/${kind}/egm/${itemKind}/${id}`)
    setTick((n) => n + 1)
  }

  const saveOverride = async (e) => {
    e.preventDefault()
    setMsg('')
    try {
      await send('PUT', '/admin/club/visitor/overrides', {
        core,
        visitor_code: ovForm.visitor_code.trim(),
        grade: ovForm.grade || null,
        channel: ovForm.channel || 'عمده',
        custom_coverage_target: ovForm.custom_coverage_target ? Number(ovForm.custom_coverage_target) : null,
      })
      setOvForm((f) => ({ ...f, visitor_code: '', custom_coverage_target: '' }))
      setMsg('گرید/کانال ویزیتور ذخیره شد.')
      setTick((n) => n + 1)
    } catch (err) {
      setMsg(err.message || 'خطا در ذخیره گرید')
    }
  }

  const toggleFreeze = async (action) => {
    setMsg('')
    const pid = Number(snapForm.plan_id || (plans.data?.plans?.find((p) => p.plan_type === 'ladder')?.id ?? 0))
    if (!pid) { setMsg('طرح نردبانی انتخاب نشده است'); return }
    try {
      await postJson(`/admin/club/visitor/snapshots/${action}`, {
        plan_id: pid,
        month: snapForm.month,
        reason: snapForm.reason,
      })
      setMsg(action === 'freeze' ? `اسنپ‌شات ماه ${snapForm.month} قفل شد.` : `قفل ماه ${snapForm.month} باز شد.`)
      setTick((n) => n + 1)
    } catch (err) {
      setMsg(err.message || 'خطا در عملیات اسنپ‌شات')
    }
  }

  return (
    <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-5 ${card}`} dir="rtl">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Settings2 size={18} className="text-emerald-400" />
          <div>
            <h3 className="text-sm sm:text-base font-bold">موتور قوانین رویدادمحور و اقتصاد EGM</h3>
            <p className={`text-xs ${sub}`}>تعریف و مدیریت قوانین JSON، سقف روزانه، ضدتقلب، ماموریت‌ها و کاتالوگ جوایز بدون تغییر کد</p>
          </div>
        </div>
        {msg && <span className="text-xs font-semibold text-emerald-400" role="status">{msg}</span>}
      </div>

      <form onSubmit={createRule} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div>
          <label className={lbl}>عنوان قانون</label>
          <input className={input} placeholder="مثلاً: فروش کالای استراتژیک" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} required />
          <span className={hint}>نام نمایشی قانون در تاریخچه امتیازات</span>
        </div>
        <div>
          <label className={lbl}>نوع رویداد (Event Type)</label>
          <select className={input} value={ruleForm.event_type} onChange={(e) => setRuleForm({ ...ruleForm, event_type: e.target.value })}>
            {kind === 'b2b' ? (
              <>
                <option value="purchase_rial">خرید خالص ریالی (purchase_rial)</option>
                <option value="basket_diversity">تنوع سبد کالا (basket_diversity)</option>
                <option value="strategic_brand">برند استراتژیک (strategic_brand)</option>
                <option value="reorder_streak">تداوم خرید ماهانه (reorder_streak)</option>
                <option value="invoice_return">کسر امتیاز مرجوعی (invoice_return)</option>
              </>
            ) : (
              <>
                <option value="invoice_sale">فروش فاکتور (invoice_sale)</option>
                <option value="strategic_product">کالای استراتژیک (strategic_product)</option>
                <option value="new_customer">مشتری جدید (new_customer)</option>
                <option value="invoice_return">جریمه مرجوعی (invoice_return)</option>
                <option value="visit_checkin">ویزیت GPS (visit_checkin)</option>
                <option value="collection_settled">وصول مطالبات (collection_settled)</option>
              </>
            )}
          </select>
          <span className={hint}>رویدادی که این قانون روی آن اجرا می‌شود</span>
        </div>
        <div>
          <label className={lbl}>امتیاز سطح (XP)</label>
          <input className={input} placeholder="مثلاً: 10 یا -10" inputMode="decimal" value={ruleForm.xp_delta} onChange={(e) => setRuleForm({ ...ruleForm, xp_delta: e.target.value })} />
          <span className={hint}>امتیاز غیرقابل خرج برای ارتقای سطح</span>
        </div>
        <div>
          <label className={lbl}>سکه جایزه (Coin)</label>
          <input className={input} placeholder="مثلاً: 5 یا -5" inputMode="decimal" value={ruleForm.coin_delta} onChange={(e) => setRuleForm({ ...ruleForm, coin_delta: e.target.value })} />
          <span className={hint}>سکه قابل خرج در کاتالوگ جوایز</span>
        </div>
        <div>
          <label className={lbl}>ضریب امتیاز (Multiplier)</label>
          <input className={input} placeholder="پیش‌فرض: 1" inputMode="decimal" value={ruleForm.multiplier} onChange={(e) => setRuleForm({ ...ruleForm, multiplier: e.target.value })} />
          <span className={hint}>ضریب تشویقی (مثلاً 2 برای ۲ برابر)</span>
        </div>
        <div>
          <label className={lbl}>سقف روزانه XP</label>
          <input className={input} placeholder="مثلاً: 200 (خالی = نامحدود)" inputMode="decimal" value={ruleForm.daily_cap} onChange={(e) => setRuleForm({ ...ruleForm, daily_cap: e.target.value })} />
          <span className={hint}>حداکثر XP مجاز در یک روز از این قانون</span>
        </div>
        <div>
          <label className={lbl}>شرط فیلتر (Condition JSON)</label>
          <input className={input} dir="ltr" placeholder='{"min_rial": 1000000}' value={ruleForm.condition_json} onChange={(e) => setRuleForm({ ...ruleForm, condition_json: e.target.value })} />
          <span className={hint}>فیلتر دلخواه: brand، min_rial، min_cartons</span>
        </div>
        <div>
          <label className={lbl}>قوانین ضدتقلب (Anti-Fraud JSON)</label>
          <input className={input} dir="ltr" placeholder='{"min_duration_sec": 120}' value={ruleForm.anti_fraud_json} onChange={(e) => setRuleForm({ ...ruleForm, anti_fraud_json: e.target.value })} />
          <span className={hint}>محدودیت min_duration_sec یا max_gps_distance_m</span>
        </div>
        <button type="submit" className="sm:col-span-2 lg:col-span-4 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 text-white cursor-pointer">
          <Plus size={14} /><span>افزودن قانون رویدادمحور</span>
        </button>
      </form>

      <div className="space-y-2">
        <div className="text-xs font-bold">قوانین فعال ({faDigits((rules.data?.rules ?? []).length)})</div>
        {(rules.data?.rules ?? []).map((r) => (
          <div key={r.id} className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
            <div className="min-w-0">
              <span className="font-bold">{r.name}</span>
              <span className={`mx-2 font-mono text-[11px] ${sub}`}>({r.event_type})</span>
              <span className="text-violet-400 font-semibold">{fa(r.xp_delta)} XP</span> ·{' '}
              <span className="text-amber-400 font-semibold">{fa(r.coin_delta)} Coin</span> ·{' '}
              <span className={sub}>ضریب {faDigits(r.multiplier)}x {r.daily_cap != null ? `· سقف ${fa(r.daily_cap)}` : ''}</span>
            </div>
            <button type="button" onClick={() => removeItem('rules', r.id)} className="text-rose-400 p-1 hover:bg-rose-500/10 rounded-lg cursor-pointer">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-white/10">
        <div className="space-y-2">
          <div className="text-xs font-bold">ماموریت‌های فعال ({faDigits((missions.data?.missions ?? []).length)})</div>
          {(missions.data?.missions ?? []).map((m) => (
            <div key={m.id} className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
              <span>{m.title} ({fa(m.target_count)}× {m.event_type})</span>
              <button type="button" onClick={() => removeItem('missions', m.id)} className="text-rose-400 p-1 cursor-pointer"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <div className="text-xs font-bold">جوایز کاتالوگ ({faDigits((rewards.data?.rewards ?? []).length)})</div>
          {(rewards.data?.rewards ?? []).map((rw) => (
            <div key={rw.id} className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
              <span>{rw.title} ({fa(rw.coin_cost)} Coin · موجودی {fa(rw.stock)})</span>
              <button type="button" onClick={() => removeItem('rewards', rw.id)} className="text-rose-400 p-1 cursor-pointer"><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      </div>
      {/* Snapshot Freeze / Unfreeze & Visitor Grade/Channel Overrides */}
      {kind === 'visitor' && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-white/10">
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold"><Lock size={14} className="text-emerald-400" /><span>قفل / بازنگری اسنپ‌شات ماهانه</span></div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className={lbl}>طرح نردبانی</label>
              <select className={input} value={snapForm.plan_id} onChange={(e) => setSnapForm({ ...snapForm, plan_id: e.target.value })}>
                <option value="">طرح نردبانی پیش‌فرض</option>
                {(plans.data?.plans ?? []).filter((p) => p.plan_type === 'ladder').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className={lbl}>سال‌ماه (YYYYMM)</label>
              <input className={input} dir="ltr" placeholder="140508" value={snapForm.month} onChange={(e) => setSnapForm({ ...snapForm, month: e.target.value })} />
            </div>
            <div>
              <label className={lbl}>علت بازنگری (اختیاری)</label>
              <input className={input} placeholder="مثلاً: اصلاح مرجوعی" value={snapForm.reason} onChange={(e) => setSnapForm({ ...snapForm, reason: e.target.value })} />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => toggleFreeze('freeze')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white cursor-pointer">
              <Lock size={13} /><span>قفل ماه</span>
            </button>
            <button type="button" onClick={() => toggleFreeze('unfreeze')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-600 text-white cursor-pointer">
              <Unlock size={13} /><span>باز کردن قفل (بازنگری)</span>
            </button>
          </div>
        </div>

        <form onSubmit={saveOverride} className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold"><UserCog size={14} className="text-sky-400" /><span>تخصیص دستی گرید و کانال ویزیتور</span></div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
            <div>
              <label className={lbl}>کد ویزیتور</label>
              <input className={input} placeholder="مثلاً: 395" value={ovForm.visitor_code} onChange={(e) => setOvForm({ ...ovForm, visitor_code: e.target.value })} required />
            </div>
            <div>
              <label className={lbl}>گرید دستی</label>
              <select className={input} value={ovForm.grade} onChange={(e) => setOvForm({ ...ovForm, grade: e.target.value })}>
                <option value="A">گرید A</option><option value="B">گرید B</option><option value="C">گرید C</option>
              </select>
            </div>
            <div>
              <label className={lbl}>کانال فروش</label>
              <select className={input} value={ovForm.channel} onChange={(e) => setOvForm({ ...ovForm, channel: e.target.value })}>
                <option value="عمده">عمده</option><option value="هورکا">هورکا</option><option value="VIP">VIP</option>
              </select>
            </div>
            <div>
              <label className={lbl}>تارگت پوشش دستی</label>
              <input className={input} inputMode="numeric" placeholder="اختیاری" value={ovForm.custom_coverage_target} onChange={(e) => setOvForm({ ...ovForm, custom_coverage_target: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="px-4 py-1.5 rounded-xl text-xs font-bold bg-sky-600 text-white cursor-pointer">ذخیره گرید و کانال</button>
          <div className="flex flex-wrap gap-1.5">
            {(overrides.data?.overrides ?? []).map((o) => (
              <span key={o.visitor_code} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${isDark ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                {o.visitor_code}: {o.grade || '—'} / {o.channel || 'عمده'}
                <button type="button" onClick={async () => { await send('DELETE', `/admin/club/visitor/overrides/${core}/${o.visitor_code}`); setTick((n) => n + 1) }} className="text-rose-400 cursor-pointer">×</button>
              </span>
            ))}
          </div>
        </form>
      </div>}
    </div>
  )
}
