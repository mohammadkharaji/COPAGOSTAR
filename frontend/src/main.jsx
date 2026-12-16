import React, { Suspense, useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/vazirmatn/arabic-400.css'
import '@fontsource/vazirmatn/arabic-500.css'
import '@fontsource/vazirmatn/arabic-600.css'
import '@fontsource/vazirmatn/arabic-700.css'
import '@fontsource/vazirmatn/arabic-800.css'
import '@fontsource/vazirmatn/latin-400.css'
import '@fontsource/vazirmatn/latin-500.css'
import '@fontsource/vazirmatn/latin-600.css'
import '@fontsource/vazirmatn/latin-700.css'
import '@fontsource/vazirmatn/latin-800.css'
import './styles/tokens.css'
import './styles/antigravity.css'
import './styles.css'
import { AppearanceProvider } from './AppearanceContext'
import { UNAUTHORIZED, logout } from './api'
import { clearOfflineSnapshots } from './lib/offlineCache'
import { lazyWithRetry, reloadOnStaleChunk } from './lib/lazyWithRetry'

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    reloadOnStaleChunk()
  })
}

const App = lazyWithRetry(() => import('./App.jsx'))
const LoginPage = lazyWithRetry(() => import('./LoginPage.jsx'))
const PasskeyEnrollPage = lazyWithRetry(() => import('./PasskeyEnrollPage.jsx'))
const FaceAuthPage = lazyWithRetry(() => import('./FaceAuthPage.jsx'))
const PasswordResetPage = lazyWithRetry(() => import('./PasswordResetPage.jsx'))

const bootFallback = (
  <div className="min-h-screen flex items-center justify-center bg-[var(--sr-bg-canvas)] text-[var(--sr-text-secondary)] text-xs" dir="rtl" role="status">
    <div className="animate-pulse flex flex-col items-center gap-2">
      <div className="w-10 h-10 rounded-2xl bg-emerald-500/20" />
      <span>در حال آماده‌سازی سامانه…</span>
    </div>
  </div>
)

function Gate() {
  const [enrollToken, setEnrollToken] = useState(() => {
    if (typeof window === 'undefined') return ''
    try {
      return new URLSearchParams(window.location.search).get('passkey_enroll') || ''
    } catch {
      return ''
    }
  })
  const [faceAuthToken, setFaceAuthToken] = useState(() => {
    if (typeof window === 'undefined') return ''
    try {
      return new URLSearchParams(window.location.search).get('face_auth') || ''
    } catch {
      return ''
    }
  })
  const [passwordResetToken, setPasswordResetToken] = useState(() => {
    if (typeof window === 'undefined') return ''
    try {
      return new URLSearchParams(window.location.search).get('password_reset') || ''
    } catch {
      return ''
    }
  })
  const [state, setState] = useState('checking')
  const [principal, setPrincipal] = useState(null)
  const [session, setSession] = useState(0)

  useEffect(() => {
    if (enrollToken || faceAuthToken || passwordResetToken) return undefined
    fetch('/api/auth/me')
      .then(async (r) => {
        if (!r.ok) {
          setPrincipal(null)
          setState('out')
          return
        }
        const data = await r.json().catch(() => null)
        setPrincipal(data)
        setState('in')
      })
      .catch(() => {
        setPrincipal(null)
        setState('out')
      })
    const out = () => {
      clearOfflineSnapshots()
      setPrincipal(null)
      setState('out')
    }
    window.addEventListener(UNAUTHORIZED, out)
    return () => window.removeEventListener(UNAUTHORIZED, out)
  }, [enrollToken, faceAuthToken, passwordResetToken])

  const signOut = useCallback(async () => {
    await logout()
    history.replaceState(null, '', location.pathname)
    setPrincipal(null)
    setState('out')
  }, [])

  if (passwordResetToken) {
    return (
      <Suspense fallback={bootFallback}>
        <PasswordResetPage
          token={passwordResetToken}
          onDone={() => {
            history.replaceState(null, '', '/')
            setPasswordResetToken('')
            setState('out')
          }}
        />
      </Suspense>
    )
  }

  if (faceAuthToken) {
    return (
      <Suspense fallback={bootFallback}>
        <FaceAuthPage
          token={faceAuthToken}
          onDone={() => {
            history.replaceState(null, '', '/')
            setFaceAuthToken('')
            setState('out')
          }}
        />
      </Suspense>
    )
  }

  if (enrollToken) {
    return (
      <Suspense fallback={bootFallback}>
        <PasskeyEnrollPage
          token={enrollToken}
          onDone={() => {
            history.replaceState(null, '', '/')
            setEnrollToken('')
            setState('out')
          }}
        />
      </Suspense>
    )
  }

  if (state === 'checking') return bootFallback
  if (state === 'out') {
    return (
      <Suspense fallback={bootFallback}>
        <LoginPage onSuccess={() => { setPrincipal(null); setSession((n) => n + 1); setState('in') }} />
      </Suspense>
    )
  }
  return (
    <Suspense fallback={bootFallback}>
      <App key={session} initialPrincipal={principal} onLogout={signOut} />
    </Suspense>
  )
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

createRoot(document.getElementById('root')).render(
  <AppearanceProvider>
    <Gate />
  </AppearanceProvider>
)
