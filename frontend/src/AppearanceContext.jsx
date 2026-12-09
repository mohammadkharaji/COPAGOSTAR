import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'copa_appearance_mode'
const VALID_MODES = ['light', 'dark', 'system']

const AppearanceContext = createContext({
  mode: 'dark',
  setMode: () => {},
  isLight: false,
  isDark: true,
  isSystem: false,
  isSolid: false,
})

export function AppearanceProvider({ children }) {
  const [mode, setModeState] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored && VALID_MODES.includes(stored)) {
        return stored
      }
    } catch {
      // Local storage disabled or unavailable
    }
    return 'dark'
  })

  const [systemIsDark, setSystemIsDark] = useState(() => {
    if (typeof window === 'undefined') return true
    return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? true
  })

  // Listen to OS-level dark/light mode preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = (e) => setSystemIsDark(e.matches)
    
    // Support modern and legacy addEventListener
    if (media.addEventListener) {
      media.addEventListener('change', handler)
    } else if (media.addListener) {
      media.addListener(handler)
    }

    return () => {
      if (media.removeEventListener) {
        media.removeEventListener('change', handler)
      } else if (media.removeListener) {
        media.removeListener(handler)
      }
    }
  }, [])

  const setMode = (nextMode) => {
    if (!VALID_MODES.includes(nextMode)) return
    setModeState(nextMode)
    try {
      localStorage.setItem(STORAGE_KEY, nextMode)
    } catch {
      // Ignore storage write errors
    }
  }

  const effectiveDark = mode === 'dark' || (mode === 'system' && systemIsDark)

  useEffect(() => {
    const root = document.documentElement
    const resolved = effectiveDark ? 'dark' : 'light'
    root.setAttribute('data-appearance', mode)
    root.setAttribute('data-resolved-theme', resolved)

    if (effectiveDark) {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }

    // Sync browser chrome / PWA status bar color with resolved theme
    if (typeof document !== 'undefined') {
      const color = effectiveDark ? '#090B0E' : '#F5F5F7'
      let meta = document.querySelector('meta[name="theme-color"]:not([media])')
      if (!meta) {
        meta = document.createElement('meta')
        meta.setAttribute('name', 'theme-color')
        document.head.appendChild(meta)
      }
      meta.setAttribute('content', color)
    }
  }, [mode, effectiveDark])

  const value = useMemo(() => ({
    mode,
    setMode,
    isLight: !effectiveDark,
    isDark: effectiveDark,
    isSystem: mode === 'system',
    isSolid: false,
  }), [mode, effectiveDark])

  return (
    <AppearanceContext.Provider value={value}>
      {children}
    </AppearanceContext.Provider>
  )
}

export function useAppearance() {
  return useContext(AppearanceContext)
}
