import { useCallback, useEffect, useState } from 'react'

const DISMISS_KEY = 'sr-pwa-install-dismissed'

export function isStandalone() {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true
}

/**
 * Wraps Chromium's beforeinstallprompt so the dashboard can show its own install button.
 * iOS Safari never fires the event: there we can only show the Share → Add to Home Screen steps.
 */
export default function usePwaInstall() {
  const [promptEvent, setPromptEvent] = useState(null)
  const [installed, setInstalled] = useState(() => isStandalone())
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1' } catch { return false }
  })

  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault()
      setPromptEvent(event)
    }
    const onInstalled = () => { setInstalled(true); setPromptEvent(null) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    const media = window.matchMedia?.('(display-mode: standalone)')
    const onChange = () => setInstalled(Boolean(media?.matches))
    media?.addEventListener?.('change', onChange)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      media?.removeEventListener?.('change', onChange)
    }
  }, [])

  const install = useCallback(async () => {
    if (!promptEvent) return 'unavailable'
    promptEvent.prompt()
    const { outcome } = await promptEvent.userChoice
    setPromptEvent(null)
    return outcome === 'accepted' ? 'accepted' : 'dismissed'
  }, [promptEvent])

  const dismiss = useCallback(() => {
    setDismissed(true)
    try { localStorage.setItem(DISMISS_KEY, '1') } catch {}
  }, [])

  const restore = useCallback(() => {
    setDismissed(false)
    try { localStorage.removeItem(DISMISS_KEY) } catch {}
  }, [])

  return { canInstall: Boolean(promptEvent), installed, dismissed, install, dismiss, restore }
}
