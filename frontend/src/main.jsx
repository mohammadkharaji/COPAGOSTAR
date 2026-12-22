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
import { ACCESS_DENIED, UNAUTHORIZED, get, logout, resetSessionCache } from './api'
import { accessKey } from './lib/offlineCache'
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

const SESSION_EVENT = 'sr_session_changed'
function notifyTabs(action) {
  try {
    localStorage.setItem(SESSION_EVENT, action + ':' + Date.now())
  } catch {
    // Private browsing can disable storage. Focus and periodic checks still run.
  }
}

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
    let active = true
    let pending = false
    let signedIn = false
    const out = () => {
      signedIn = false
      resetSessionCache()
      setPrincipal(null)
      setState('out')
    }
    const check = async () => {
      if (pending) return
      pending = true
      try {
        const data = await get('/auth/me')
        if (!active) return
        if (!data?.user) return out()
        signedIn = true
        setPrincipal(previous => JSON.stringify(previous) === JSON.stringify(data) ? previous : data)
        setState('in')
      } catch (error) {
        if (active && error.name !== 'AbortError' && (!signedIn || [401, 403].includes(error.status))) out()
      } finally {
        pending = false
      }
    }
    const refresh = () => {
      if (signedIn && !document.hidden) check()
    }
    const storage = (event) => {
      if (event.key !== SESSION_EVENT) return
      out()
      if (event.newValue?.startsWith('login:')) {
        setState('checking')
        setSession(n => n + 1)
      }
    }
    check()
    const timer = setInterval(refresh, 30000)
    window.addEventListener('storage', storage)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener(ACCESS_DENIED, refresh)
    window.addEventListener(UNAUTHORIZED, out)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener(ACCESS_DENIED, refresh)
      window.removeEventListener(UNAUTHORIZED, out)
    }
  }, [enrollToken, faceAuthToken, passwordResetToken, session])

  const signOut = useCallback(async () => {
    const request = logout()
    window.dispatchEvent(new Event(UNAUTHORIZED))
    notifyTabs('logout')
    setState('checking')
    await request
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
        <LoginPage onSuccess={() => {
          resetSessionCache()
          notifyTabs('login')
          setPrincipal(null)
          setSession((n) => n + 1)
          setState('checking')
        }} />
      </Suspense>
    )
  }
  return (
    <Suspense fallback={bootFallback}>
      <App key={accessKey(principal)} initialPrincipal={principal} onLogout={signOut} />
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
