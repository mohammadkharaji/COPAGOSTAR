import { useMemo } from 'react'
import { useAppearance } from './AppearanceContext'

export function getActiveModule(page) {
  if (page === 'club_b2b') return 'club_b2b'
  if (page === 'club_visitor') return 'club_visitor'
  return 'sales'
}

export default function AmbientCanvas() {
  const { isDark } = useAppearance()
  return (
    <div
      className={`fixed inset-0 pointer-events-none -z-10 transition-colors duration-300 ${
        isDark ? 'bg-[#090B0E]' : 'bg-[#F4F6FA]'
      }`}
      aria-hidden="true"
    />
  )
}
