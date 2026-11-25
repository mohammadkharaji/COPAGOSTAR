import { useState } from 'react'
import { postJson } from '../api'

export function PasswordDialog({ onClose }) {
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [err, setErr] = useState('')
  const [ok, setOk] = useState(false)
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
    <div className="exec-modal-backdrop" role="dialog" aria-modal="true" aria-label="تغییر رمز" onClick={onClose}>
      <form className="exec-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3>تغییر رمز</h3>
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
    </div>
  )
}
