import { useEffect, useState } from 'react'
import { listMyPasskeys, postJson } from '../api'
import PasskeySettingsPanel from '../passkey/PasskeySettingsPanel'

export function PasswordDialog({ onClose, me = null }) {
  const [tab, setTab] = useState('password')
  const [passkeyData, setPasskeyData] = useState(null)
  const [passkeyEnabled, setPasskeyEnabled] = useState(() => (
    me && typeof me.passkey_policy === 'string' ? me.passkey_policy !== 'off' : false
  ))

  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState(false)

  useEffect(() => {
    if (me && me.passkey_policy === 'off') {
      setPasskeyEnabled(false)
      return undefined
    }
    let active = true
    listMyPasskeys()
      .then((res) => {
        if (!active || !res) return
        setPasskeyData(res)
        setPasskeyEnabled(res.policy && res.policy !== 'off')
      })
      .catch(() => {
        if (active) setPasskeyEnabled(false)
      })
    return () => {
      active = false
    }
  }, [me])

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    if (next.length < 8) return setErr('رمز جدید باید حداقل ۸ نویسه باشد')
    if (next !== again) return setErr('تکرار رمز با رمز جدید یکی نیست')
    try {
      await postJson('/admin/me/password', { current_password: cur, new_password: next })
      setOk(true)
    } catch (ex) {
      setErr(ex?.message || 'تغییر رمز انجام نشد')
    }
  }

  return (
    <div className="exec-modal-backdrop" role="dialog" aria-modal="true" aria-label="تنظیمات امنیت و رمز عبور" onClick={onClose}>
      <div className="exec-modal" onClick={(e) => e.stopPropagation()}>
        <h3>{passkeyEnabled ? 'امنیت حساب کاربری' : 'تغییر رمز'}</h3>

        {passkeyEnabled && (
          <div className="flex items-center gap-1.5 mb-4 p-1 rounded-xl bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)]" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'password'}
              onClick={() => setTab('password')}
              className={`sr-focus-ring flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                tab === 'password'
                  ? 'bg-emerald-700 text-white'
                  : 'text-[var(--sr-text-secondary)] hover:text-[var(--sr-text-primary)]'
              }`}
            >
              تغییر رمز عبور
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'passkey'}
              onClick={() => setTab('passkey')}
              className={`sr-focus-ring flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                tab === 'passkey'
                  ? 'bg-emerald-700 text-white'
                  : 'text-[var(--sr-text-secondary)] hover:text-[var(--sr-text-primary)]'
              }`}
            >
              ورود با چهره (Passkey)
            </button>
          </div>
        )}

        {tab === 'password' ? (
          <form onSubmit={submit}>
            {ok ? (
              <p>رمز تغییر کرد. نشست‌های دیگر بسته شدند؛ با رمز جدید وارد شوید.</p>
            ) : (
              <>
                <label>رمز فعلی<input type="password" dir="ltr" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} required /></label>
                <label>رمز جدید<input type="password" dir="ltr" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required /></label>
                <label>تکرار رمز جدید<input type="password" dir="ltr" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required /></label>
                {err && <p className="exec-modal-err" role="alert">{err}</p>}
                <div className="exec-modal-actions">
                  <button type="button" onClick={onClose}>انصراف</button>
                  <button type="submit" className="primary">ثبت رمز جدید</button>
                </div>
              </>
            )}
            {ok && <div className="exec-modal-actions"><button type="button" className="primary" onClick={onClose}>بستن</button></div>}
          </form>
        ) : (
          <div className="space-y-4">
            <PasskeySettingsPanel initialData={passkeyData} />
            <div className="exec-modal-actions">
              <button type="button" onClick={onClose}>بستن</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
