import { forwardRef } from 'react'

const MOTION_PROPS = new Set([
  'initial',
  'animate',
  'exit',
  'transition',
  'variants',
  'whileHover',
  'whileTap',
  'whileFocus',
  'whileInView',
  'viewport',
  'layout',
  'layoutId',
  'drag',
  'dragControls',
  'dragListener',
  'dragConstraints',
  'dragElastic',
  'dragMomentum',
  'onDragEnd',
])

const stripMotionProps = (props) => {
  const clean = {}
  for (const [k, v] of Object.entries(props)) {
    if (!MOTION_PROPS.has(k)) clean[k] = v
  }
  return clean
}

const cache = new Map()

export const motion = new Proxy(
  {},
  {
    get(_target, tag) {
      if (!cache.has(tag)) {
        const Tag = String(tag)
        const Comp = forwardRef(function MotionShim(props, ref) {
          return <Tag ref={ref} {...stripMotionProps(props)} />
        })
        Comp.displayName = `motion.${Tag}`
        cache.set(tag, Comp)
      }
      return cache.get(tag)
    },
  },
)

export function AnimatePresence({ children }) {
  return <>{children}</>
}

export function MotionConfig({ children }) {
  return <>{children}</>
}

export function useDragControls() {
  return { start: () => {} }
}

export function useMotionValue(initial = 0) {
  return { get: () => initial, set: () => {} }
}

export function useTransform(_mv, _input, output) {
  return Array.isArray(output) ? output[0] : 1
}

export function animate() {
  return { stop: () => {} }
}
