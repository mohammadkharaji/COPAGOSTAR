import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'copa_appearance_mode'
const DENSITY_KEY = 'copa_density_mode'
const VALID_MODES = ['light', 'dark', 'system']
const VALID_DENSITIES = ['airy', 'standard', 'analyst']

const AppearanceContext = createContext({
  mode: 'dark',
  setMode: () => {},
  density: 'standard',
  setDensity: () => {},
  cycleDensity: () => {},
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

  const [density, setDensityState] = useState(() => {
    try {
      const stored = localStorage.getItem(DENSITY_KEY)
      if (stored && VALID_DENSITIES.includes(stored)) return stored
    } catch {
      // Ignore storage read errors
    }
    return 'standard'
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

  const setDensity = (nextDensity) => {
    if (!VALID_DENSITIES.includes(nextDensity)) return
    setDensityState(nextDensity)
    try {
      localStorage.setItem(DENSITY_KEY, nextDensity)
    } catch {
      // Ignore storage write errors
    }
  }

  const cycleDensity = () => {
    const idx = VALID_DENSITIES.indexOf(density)
    setDensity(VALID_DENSITIES[(idx + 1) % VALID_DENSITIES.length])
  }

  const effectiveDark = mode === 'dark' || (mode === 'system' && systemIsDark)

  useEffect(() => {
    const root = document.documentElement
    const resolved = effectiveDark ? 'dark' : 'light'
    root.setAttribute('data-appearance', mode)
    root.setAttribute('data-resolved-theme', resolved)
    root.setAttribute('data-density', density)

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
  }, [mode, effectiveDark, density])

  const value = useMemo(() => ({
    mode,
    setMode,
    density,
    setDensity,
    cycleDensity,
    isLight: !effectiveDark,
    isDark: effectiveDark,
    isSystem: mode === 'system',
    isSolid: false,
  }), [mode, effectiveDark, density])

  return (
    <AppearanceContext.Provider value={value}>
      {children}
    </AppearanceContext.Provider>
  )
}

export function useAppearance() {
  return useContext(AppearanceContext)
}
