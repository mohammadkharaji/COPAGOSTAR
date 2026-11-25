import { useState } from 'react'
import { Plus, Settings2, Trash2 } from 'lucide-react'
import { postJson, send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa, faDigits } from '../format'

export default function EgmAdminPanel() {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState('')
  const rules = useApi('/club/visitor/egm/rules', { v: tick })
  const missions = useApi('/club/visitor/egm/missions', { v: tick })
  const rewards = useApi('/club/visitor/egm/rewards', { v: tick })

  const [ruleForm, setRuleForm] = useState({
    name: '', event_type: 'invoice_sale', xp_delta: '10', coin_delta: '5',
    multiplier: '1', daily_cap: '200', condition_json: '{}', anti_fraud_json: '{}',
  })

  const card = isDark
    ? 'bg-[#0B100E]/75 backdrop-blur-2xl border-emerald-500/15 text-slate-100'
    : 'bg-white/90 backdrop-blur-xl border-slate-200/80 text-slate-900'
  const input = isDark
    ? 'bg-white/5 border-white/10 text-slate-100 rounded-xl px-3 py-2 text-xs border'
    : 'bg-white border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs border'
  const sub = isDark ? 'text-slate-400' : 'text-slate-500'

  const createRule = async (e) => {
    e.preventDefault()
    setMsg('')
    try {
      const cond = JSON.parse(ruleForm.condition_json || '{}')
      const fraud = JSON.parse(ruleForm.anti_fraud_json || '{}')
      await postJson('/club/visitor/egm/rules', {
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

  const removeItem = async (kind, id) => {
    await send('DELETE', `/club/visitor/egm/${kind}/${id}`)
    setTick((n) => n + 1)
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

      <form onSubmit={createRule} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input className={input} placeholder="عنوان قانون" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} required />
        <select className={input} value={ruleForm.event_type} onChange={(e) => setRuleForm({ ...ruleForm, event_type: e.target.value })}>
          <option value="invoice_sale">فروش فاکتور (invoice_sale)</option>
          <option value="strategic_product">کالای استراتژیک (strategic_product)</option>
          <option value="new_customer">مشتری جدید (new_customer)</option>
          <option value="invoice_return">جریمه مرجوعی (invoice_return)</option>
          <option value="visit_checkin">ویزیت GPS (visit_checkin)</option>
          <option value="collection_settled">وصول مطالبات (collection_settled)</option>
        </select>
        <input className={input} placeholder="XP" inputMode="decimal" value={ruleForm.xp_delta} onChange={(e) => setRuleForm({ ...ruleForm, xp_delta: e.target.value })} />
        <input className={input} placeholder="Coin" inputMode="decimal" value={ruleForm.coin_delta} onChange={(e) => setRuleForm({ ...ruleForm, coin_delta: e.target.value })} />
        <input className={input} placeholder="ضریب (Multiplier)" inputMode="decimal" value={ruleForm.multiplier} onChange={(e) => setRuleForm({ ...ruleForm, multiplier: e.target.value })} />
        <input className={input} placeholder="سقف روزانه XP" inputMode="decimal" value={ruleForm.daily_cap} onChange={(e) => setRuleForm({ ...ruleForm, daily_cap: e.target.value })} />
        <input className={input} dir="ltr" placeholder='شرط JSON: {"min_rial": 1000000}' value={ruleForm.condition_json} onChange={(e) => setRuleForm({ ...ruleForm, condition_json: e.target.value })} />
        <input className={input} dir="ltr" placeholder='ضدتقلب JSON: {"min_duration_sec": 120}' value={ruleForm.anti_fraud_json} onChange={(e) => setRuleForm({ ...ruleForm, anti_fraud_json: e.target.value })} />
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
    </div>
  )
}
