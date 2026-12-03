import { useMemo } from 'react'
import { useAppearance } from './AppearanceContext'

export function getActiveModule(page) {
  if (page === 'club_b2b') return 'club_b2b'
  if (page === 'club_visitor') return 'club_visitor'
  return 'sales'
}

export default function AmbientCanvas({ page }) {
  const { isDark } = useAppearance()
  const moduleType = getActiveModule(page)

  const lightMesh = useMemo(() => {
    switch (moduleType) {
      case 'club_b2b':
        return {
          orbTopRight: 'bg-[#FDE68A]/55',
          orbBottomLeft: 'bg-[#E0ECFF]/90',
          orbCenter: 'bg-[#EDE9FE]/80',
        }
      case 'club_visitor':
        return {
          orbTopRight: 'bg-[#CCFBF1]/70',
          orbBottomLeft: 'bg-[#E0ECFF]/90',
          orbCenter: 'bg-[#EDE9FE]/80',
        }
      case 'sales':
      default:
        return {
          orbTopRight: 'bg-[#E0ECFF]/95',
          orbBottomLeft: 'bg-[#EDE9FE]/90',
          orbCenter: 'bg-[#DBEAFE]/80',
        }
    }
  }, [moduleType])

  const darkMesh = useMemo(() => {
    switch (moduleType) {
      case 'club_b2b':
        return {
          orbTopRight: 'bg-[#1E1B4B]/70',
          orbBottomLeft: 'bg-[#0F172A]/85',
          orbCenter: 'bg-[#FF9F0A]/12',
        }
      case 'club_visitor':
        return {
          orbTopRight: 'bg-[#0F172A]/85',
          orbBottomLeft: 'bg-[#1E1B4B]/70',
          orbCenter: 'bg-[#30D158]/10',
        }
      case 'sales':
      default:
        return {
          orbTopRight: 'bg-[#0F172A]/90',
          orbBottomLeft: 'bg-[#1E1B4B]/80',
          orbCenter: 'bg-[#0A84FF]/14',
        }
    }
  }, [moduleType])

  const mesh = isDark ? darkMesh : lightMesh

  return (
    <div
      className="fixed inset-0 pointer-events-none -z-10 overflow-hidden transition-colors duration-700"
      style={{ backgroundColor: isDark ? '#07090E' : '#F4F6FA' }}
      aria-hidden="true"
    >
      {/* Ambient Mesh Orbs fixed behind viewport for Apple Glass depth */}
      <div
        className={`absolute -top-40 -right-32 w-[680px] h-[680px] rounded-full blur-[140px] transition-all duration-700 ${mesh.orbTopRight}`}
      />
      <div
        className={`absolute -bottom-44 -left-32 w-[660px] h-[660px] rounded-full blur-[140px] transition-all duration-700 ${mesh.orbBottomLeft}`}
      />
      <div
        className={`absolute top-1/4 left-1/3 w-[520px] h-[520px] rounded-full blur-[130px] transition-all duration-700 ${mesh.orbCenter}`}
      />
      {/* Subtle atmospheric top edge gradient matching Dribbble 27523407 / 27523416 */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{
          background: isDark
            ? 'radial-gradient(ellipse 75% 55% at 15% 15%, rgba(10, 132, 255, 0.14), transparent 65%), radial-gradient(ellipse 70% 55% at 85% 80%, rgba(191, 90, 242, 0.10), transparent 65%)'
            : 'radial-gradient(ellipse 75% 55% at 15% 15%, rgba(10, 132, 255, 0.12), transparent 65%), radial-gradient(ellipse 70% 55% at 85% 85%, rgba(191, 90, 242, 0.09), transparent 65%)',
        }}
      />
    </div>
  )
}
