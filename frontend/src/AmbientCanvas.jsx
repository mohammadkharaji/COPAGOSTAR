import { useMemo } from 'react'
import { useAppearance } from './AppearanceContext'

export function getActiveModule(page) {
  if (page === 'club_b2b') return 'club_b2b'
  if (page === 'club_visitor') return 'club_visitor'
  return 'sales'
}

export default function AmbientCanvas({ page }) {
  const { mode, isDark } = useAppearance()

  // Disabled in solid (performance) mode
  if (mode === 'solid') {
    return null
  }

  const moduleType = getActiveModule(page)

  const orbConfig = useMemo(() => {
    switch (moduleType) {
      case 'club_b2b':
        // Module 2: باشگاه مشتریان (B2B) - Warm Gold & Amber matching Copa Gostar Talaei
        return isDark
          ? {
              orb1: 'from-[#F59E0B]/20 via-[#4F46E5]/18 to-transparent',
              orb2: 'from-[#1E3A8A]/28 via-[#D97706]/14 to-transparent',
              orb3: 'from-[#312E81]/24 via-[#F59E0B]/10 to-transparent',
            }
          : {
              orb1: 'from-[#E0ECFF] via-[#FEF3C7]/70 to-transparent',
              orb2: 'from-[#EDE9FE] via-[#FDE68A]/50 to-transparent',
              orb3: 'from-[#E0ECFF]/80 via-[#F59E0B]/10 to-transparent',
            }
      case 'club_visitor':
        // Module 3: باشگاه ویزیتورها - Energetic Emerald & Sapphire
        return isDark
          ? {
              orb1: 'from-[#10B981]/18 via-[#312E81]/25 to-transparent',
              orb2: 'from-[#1E40AF]/25 via-[#10B981]/14 to-transparent',
              orb3: 'from-[#4338CA]/22 via-[#059669]/12 to-transparent',
            }
          : {
              orb1: 'from-[#E0ECFF] via-[#D1FAE5]/65 to-transparent',
              orb2: 'from-[#EDE9FE] via-[#A7F3D0]/45 to-transparent',
              orb3: 'from-[#E0ECFF]/85 via-[#EDE9FE]/60 to-transparent',
            }
      case 'sales':
      default:
        // Module 1: آنالیز و فروش - Apple Glassmorphism Cool Sapphire & Indigo
        return isDark
          ? {
              orb1: 'from-[#1E3A8A]/32 via-[#312E81]/24 to-transparent',
              orb2: 'from-[#3730A3]/26 via-[#1D4ED8]/18 to-transparent',
              orb3: 'from-[#0F172A]/40 via-[#4338CA]/18 to-transparent',
            }
          : {
              orb1: 'from-[#E0ECFF] via-[#E0ECFF]/70 to-transparent',
              orb2: 'from-[#EDE9FE] via-[#EDE9FE]/70 to-transparent',
              orb3: 'from-[#E0ECFF]/75 via-[#EDE9FE]/55 to-transparent',
            }
    }
  }, [moduleType, isDark])

  return (
    <div
      className={`fixed inset-0 pointer-events-none -z-10 overflow-hidden transition-colors duration-700 ${
        isDark ? 'bg-[#07090E]' : 'bg-[#F4F6FA]'
      }`}
      aria-hidden="true"
    >
      {/* Dynamic ambient radial blurred orbs */}
      <div
        className={`absolute -top-32 -right-32 w-[620px] h-[620px] rounded-full bg-gradient-to-br ${orbConfig.orb1} blur-[120px] ${
          isDark ? 'opacity-65' : 'opacity-80'
        } transition-all duration-700 ease-in-out`}
      />
      <div
        className={`absolute -bottom-36 -left-32 w-[580px] h-[580px] rounded-full bg-gradient-to-tr ${orbConfig.orb2} blur-[120px] ${
          isDark ? 'opacity-60' : 'opacity-80'
        } transition-all duration-700 ease-in-out`}
      />
      <div
        className={`absolute top-1/3 left-1/4 w-[480px] h-[480px] rounded-full bg-gradient-to-r ${orbConfig.orb3} blur-[120px] ${
          isDark ? 'opacity-50' : 'opacity-65'
        } transition-all duration-700 ease-in-out`}
      />
    </div>
  )
}
