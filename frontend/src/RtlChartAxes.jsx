/** Shared RTL Recharts axis helpers for consistent right-to-left reading order and WCAG contrast. */

export function rtlXAxisProps(isDark, extra = {}) {
  return {
    reversed: true,
    tickLine: false,
    axisLine: false,
    tick: {
      fill: isDark ? '#94A3B8' : '#475569',
      fontSize: 11,
      fontFamily: 'Vazirmatn',
    },
    ...extra,
  }
}

export function rtlYAxisProps(isDark, extra = {}) {
  return {
    orientation: 'right',
    tickLine: false,
    axisLine: false,
    width: 60,
    tick: {
      fill: isDark ? '#94A3B8' : '#475569',
      fontSize: 11,
      fontFamily: 'Vazirmatn',
    },
    ...extra,
  }
}
