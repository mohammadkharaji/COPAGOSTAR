import { useCallback, useRef } from 'react'

/**
 * DepthChartCard — a true multi-plane parallax shell for charts.
 *
 * Where `SpatialTiltCard` tilts a whole card as one rigid plane, this keeps the
 * chart body flat (Recharts stays readable and never reflows) and instead
 * separates three layers along the Z-axis:
 *
 *   layer 1 (back)  —— a faint grid/glow plane that drifts opposite the pointer
 *   layer 2 (base)  —— the opaque card surface carrying the chart itself
 *   layer 3 (front) —— the header/pills, pushed toward the viewer
 *
 * Motion is disabled entirely under `prefers-reduced-motion`, and the offsets
 * are written as CSS custom properties so React never re-renders on move.
 */

const LAYER_SHIFT = { back: -0.55, mid: 0, front: 0.75 }

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function DepthChartCard({
  children,
  header = null,
  className = '',
  intensity = 14,
  core = 'kg',
  ...rest
}) {
  const ref = useRef(null)

  const handleMove = useCallback(
    (e) => {
      const el = ref.current
      if (!el || prefersReducedMotion()) return
      if (e.pointerType === 'touch') return
      const rect = el.getBoundingClientRect()
      if (!rect.width || !rect.height) return
      const px = (e.clientX - rect.left) / rect.width - 0.5
      const py = (e.clientY - rect.top) / rect.height - 0.5
      el.style.setProperty('--dcc-px', px.toFixed(3))
      el.style.setProperty('--dcc-py', py.toFixed(3))
      el.style.setProperty('--dcc-on', '1')
    },
    [],
  )

  const handleLeave = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--dcc-px', '0')
    el.style.setProperty('--dcc-py', '0')
    el.style.setProperty('--dcc-on', '0')
  }, [])

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      data-core={core}
      style={{ '--dcc-intensity': `${intensity}px` }}
      className={`dcc-shell ${className}`}
      {...rest}
    >
      <div aria-hidden="true" className="dcc-back" />
      <div className="dcc-base">
        {header != null && <div className="dcc-front">{header}</div>}
        <div className="dcc-body">{children}</div>
      </div>
    </div>
  )
}

export default DepthChartCard
