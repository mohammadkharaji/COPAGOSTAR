export function dispatchPinTicket(detail) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('sr-pin-ticket', { detail }))
}
