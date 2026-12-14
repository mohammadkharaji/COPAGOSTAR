import { useEffect, useRef, useState } from 'react'

export const NAV_CHORD_MAP = {
  KeyO: { page: 'overview', label: 'نمای کلی', shortcut: 'G+O' },
  KeyT: { page: 'target', label: 'پایش تارگت', shortcut: 'G+T' },
  KeyI: { page: 'inventory', label: 'موجودی انبارها', shortcut: 'G+I' },
  KeyB: { page: 'branch', label: 'عملکرد شعب', shortcut: 'G+B' },
}

export const PAGE_SHORTCUTS = Object.values(NAV_CHORD_MAP).reduce((acc, entry) => {
  acc[entry.page] = entry.shortcut
  return acc
}, {})

function isEditableElement(target) {
  if (!target || typeof target !== 'object') return false
  const tag = (target.tagName || '').toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  if (target.isContentEditable) return true
  if (typeof target.closest === 'function' && target.closest('[contenteditable="true"]')) return true
  return false
}

/**
 * Two-key navigation shortcuts using physical key codes (`e.code`) so they
 * work identically under both Persian and English keyboard layouts:
 * G then O -> overview, G then T -> target, G then I -> inventory, G then B -> branch.
 */
export function useKeyboardShortcuts({ allowedPages, onNavigate, disabled = false }) {
  const [chordPending, setChordPending] = useState(false)
  const timerRef = useRef(null)

  useEffect(() => {
    if (disabled) {
      setChordPending(false)
      return undefined
    }

    const clearChord = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      setChordPending(false)
    }

    const onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isEditableElement(e.target)) {
        if (chordPending) clearChord()
        return
      }

      if (e.code === 'Escape' && chordPending) {
        clearChord()
        return
      }

      if (!chordPending && e.code === 'KeyG' && !e.repeat) {
        setChordPending(true)
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => {
          setChordPending(false)
          timerRef.current = null
        }, 1200)
        return
      }

      if (chordPending) {
        const match = NAV_CHORD_MAP[e.code]
        clearChord()
        if (!match) return
        if (Array.isArray(allowedPages) && !allowedPages.includes(match.page)) return
        e.preventDefault()
        onNavigate?.(match.page)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [allowedPages, onNavigate, disabled, chordPending])

  return { chordPending }
}
