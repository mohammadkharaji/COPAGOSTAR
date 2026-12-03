import { Moon, Sun } from 'lucide-react'
import { motion } from 'motion/react'
import { useAppearance } from './AppearanceContext'

export function ThemeToggle({ compact = false, showLabels = false }) {
  const { mode, setMode, isDark } = useAppearance()

  if (compact && !showLabels) {
    return (
      <button
        type="button"
        onClick={() => setMode(isDark ? 'light' : 'dark')}
        className={`w-9 h-9 rounded-full flex items-center justify-center transition-all select-none cursor-pointer border ${
          isDark
            ? 'bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.10] text-[#FF9F0A] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
            : 'bg-white/80 hover:bg-white border-white/90 text-[#0A84FF] shadow-[0_4px_16px_rgba(15,23,42,0.06)]'
        }`}
        aria-label={isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تیره'}
        title={isDark ? 'حالت روشن شیشه‌ای (Light Glass)' : 'حالت تیره شیشه‌ای (Dark Glass)'}
      >
        {isDark ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    )
  }

  return (
    <div
      role="group"
      aria-label="تغییر پوسته روشن و تیره"
      className={`inline-flex items-center p-1 rounded-full border backdrop-blur-xl transition-all select-none ${
        isDark
          ? 'bg-[#161B26]/80 border-white/[0.10] shadow-[0_8px_24px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.1)]'
          : 'bg-white/75 border-white/90 shadow-[0_6px_20px_rgba(15,23,42,0.06),0_0_0_1px_rgba(15,23,42,0.05)]'
      }`}
    >
      <button
        type="button"
        onClick={() => setMode('light')}
        aria-pressed={!isDark}
        className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
          !isDark ? 'text-white' : 'text-slate-400 hover:text-slate-200'
        }`}
        title="حالت روشن شیشه‌ای"
      >
        {!isDark && (
          <motion.span
            layoutId="themeTogglePill"
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="absolute inset-0 rounded-full bg-[#0A84FF] shadow-[0_2px_10px_rgba(10,132,255,0.35)]"
          />
        )}
        <Sun size={13} className="relative z-10" />
        {showLabels && <span className="relative z-10">روشن</span>}
      </button>

      <button
        type="button"
        onClick={() => setMode('dark')}
        aria-pressed={isDark}
        className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer ${
          isDark ? 'text-white' : 'text-slate-500 hover:text-slate-900'
        }`}
        title="حالت تیره شیشه‌ای"
      >
        {isDark && (
          <motion.span
            layoutId="themeTogglePill"
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            className="absolute inset-0 rounded-full bg-[#0A84FF] shadow-[0_2px_12px_rgba(10,132,255,0.45)]"
          />
        )}
        <Moon size={13} className="relative z-10" />
        {showLabels && <span className="relative z-10">تیره</span>}
      </button>
    </div>
  )
}

export default function AppearanceSwitcher({ compact = false, showLabels = false }) {
  return <ThemeToggle compact={compact} showLabels={showLabels} />
}
