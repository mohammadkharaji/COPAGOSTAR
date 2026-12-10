import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/vazirmatn/400.css'
import '@fontsource/vazirmatn/500.css'
import '@fontsource/vazirmatn/600.css'
import '@fontsource/vazirmatn/700.css'
import '@fontsource/vazirmatn/800.css'
import './styles/tokens.css'
import './styles.css'
import './kokonut.css'
import { MotionConfig } from './lib/motionShim'
import App from './App.jsx'
import LoginPage from './LoginPage.jsx'
import { AppearanceProvider } from './AppearanceContext'
import { UNAUTHORIZED, logout } from './api'

function Gate() {
  const [state, setState] = useState('checking')
  const [session, setSession] = useState(0)

  useEffect(() => {
    fetch('/api/auth/me').then((r) => setState(r.ok ? 'in' : 'out')).catch(() => setState('out'))
    const out = () => setState('out')
    window.addEventListener(UNAUTHORIZED, out)
    return () => window.removeEventListener(UNAUTHORIZED, out)
  }, [])

  const signOut = useCallback(async () => {
    await logout()
    history.replaceState(null, '', location.pathname)
    setState('out')
  }, [])

  if (state === 'checking') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] dark:bg-[#090C0B] text-slate-500 text-xs" dir="rtl" role="status">
        <div className="animate-pulse flex flex-col items-center gap-2">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20" />
          <span>در حال آماده‌سازی سامانه…</span>
        </div>
      </div>
    )
  }
  if (state === 'out') return <LoginPage onSuccess={() => { setSession((n) => n + 1); setState('in') }} />
  return <App key={session} onLogout={signOut} />
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <MotionConfig reducedMotion="user">
    <AppearanceProvider>
      <Gate />
    </AppearanceProvider>
  </MotionConfig>
)
