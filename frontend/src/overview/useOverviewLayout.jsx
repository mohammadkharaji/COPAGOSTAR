import { useState, useCallback, useMemo, useRef } from 'react'
import { GripVertical } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'

export const OVERVIEW_LAYOUT_STORAGE_KEY = 'sr_overview_layout_v2'

export const COL_SPAN_CLASS = {
  3: 'col-span-1 md:col-span-2 lg:col-span-3',
  4: 'col-span-2 md:col-span-3 lg:col-span-4',
  5: 'col-span-2 md:col-span-3 lg:col-span-5',
  6: 'col-span-2 md:col-span-3 lg:col-span-6',
  7: 'col-span-2 md:col-span-6 lg:col-span-7',
  8: 'col-span-2 md:col-span-6 lg:col-span-8',
  9: 'col-span-2 md:col-span-6 lg:col-span-9',
  10: 'col-span-2 md:col-span-6 lg:col-span-10',
  11: 'col-span-2 md:col-span-6 lg:col-span-11',
  12: 'col-span-2 md:col-span-6 lg:col-span-12',
}

export function clampCols(cols) {
  const n = Number(cols)
  if (!Number.isFinite(n)) return 4
  return Math.max(3, Math.min(12, Math.round(n)))
}

export function clampHeight(height) {
  const n = Number(height)
  if (!Number.isFinite(n)) return undefined
  return Math.max(120, Math.min(900, Math.round(n)))
}

export function reconcileOrder(saved, defaults) {
  if (!Array.isArray(saved) || saved.length === 0) return [...defaults]
  const valid = new Set(defaults)
  const seen = new Set()
  const merged = []
  for (const id of saved) {
    if (valid.has(id) && !seen.has(id)) {
      seen.add(id)
      merged.push(id)
    }
  }
  for (const id of defaults) {
    if (!seen.has(id)) merged.push(id)
  }
  return merged
}

export function reorderList(list, fromId, toId) {
  if (!fromId || !toId || fromId === toId) return list
  const fromIdx = list.indexOf(fromId)
  const toIdx = list.indexOf(toId)
  if (fromIdx === -1 || toIdx === -1) return list
  const next = [...list]
  const [moved] = next.splice(fromIdx, 1)
  next.splice(toIdx, 0, moved)
  return next
}

function loadStoredState() {
  try {
    const raw = window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)
    if (!raw) return { order: null, sizes: {} }
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return { order: parsed, sizes: {} }
    }
    if (parsed && typeof parsed === 'object') {
      return {
        order: Array.isArray(parsed.order) ? parsed.order : null,
        sizes: parsed.sizes && typeof parsed.sizes === 'object' ? parsed.sizes : {},
      }
    }
    return { order: null, sizes: {} }
  } catch {
    return { order: null, sizes: {} }
  }
}

function saveStoredState(state) {
  try {
    window.localStorage.setItem(OVERVIEW_LAYOUT_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function useOverviewLayout(defaultOrder = []) {
  const [stored, setStored] = useState(() => loadStoredState())
  const [editMode, setEditMode] = useState(false)
  const [dragState, setDragState] = useState({ draggingId: null, overId: null })

  const order = useMemo(
    () => reconcileOrder(stored.order, defaultOrder),
    [stored.order, defaultOrder],
  )

  const sizes = stored.sizes || {}

  const isCustomized = useMemo(() => {
    const hasCustomOrder =
      Array.isArray(stored.order) &&
      stored.order.length > 0 &&
      (order.length !== defaultOrder.length || order.some((id, idx) => id !== defaultOrder[idx]))
    const hasCustomSizes = Object.keys(sizes).length > 0
    return hasCustomOrder || hasCustomSizes
  }, [stored.order, sizes, order, defaultOrder])

  const onDragStart = useCallback((id) => {
    setDragState({ draggingId: id, overId: null })
  }, [])

  const onDragOver = useCallback((id) => {
    setDragState((prev) => {
      if (!prev.draggingId || prev.draggingId === id) return prev
      if (prev.overId === id) return prev
      return { ...prev, overId: id }
    })
  }, [])

  const onDrop = useCallback((targetId) => {
    setDragState((prev) => {
      if (prev.draggingId && prev.draggingId !== targetId) {
        const sourceId = prev.draggingId
        setStored((curr) => {
          const baseOrder = reconcileOrder(curr.order, defaultOrder)
          const next = {
            order: reorderList(baseOrder, sourceId, targetId),
            sizes: curr.sizes || {},
          }
          saveStoredState(next)
          return next
        })
      }
      return { draggingId: null, overId: null }
    })
  }, [defaultOrder])

  const onDragEnd = useCallback(() => {
    setDragState({ draggingId: null, overId: null })
  }, [])

  const onResizeCard = useCallback((id, nextSize) => {
    setStored((curr) => {
      const prevSizes = curr.sizes || {}
      const updated = { ...prevSizes }
      if (!nextSize || (nextSize.cols == null && nextSize.height == null)) {
        delete updated[id]
      } else {
        updated[id] = {
          ...(nextSize.cols != null ? { cols: clampCols(nextSize.cols) } : {}),
          ...(nextSize.height != null ? { height: clampHeight(nextSize.height) } : {}),
        }
      }
      const next = {
        order: curr.order,
        sizes: updated,
      }
      saveStoredState(next)
      return next
    })
  }, [])

  const resetLayout = useCallback(() => {
    setStored({ order: null, sizes: {} })
    try {
      window.localStorage.removeItem(OVERVIEW_LAYOUT_STORAGE_KEY)
    } catch {
      // ignore
    }
  }, [])

  return {
    order,
    sizes,
    editMode,
    setEditMode,
    dragState,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    onResizeCard,
    resetLayout,
    isCustomized,
  }
}

export function DraggableCard({
  id,
  dragState,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onResize,
  defaultCols = 4,
  customSize = null,
  editMode = false,
  className = '',
  handlePosition = 'top-2.5 left-2.5',
  label = 'کارت',
  children,
}) {
  const { isDark } = useAppearance()
  const cardRef = useRef(null)
  const [handleArmed, setHandleArmed] = useState(false)
  const [resizing, setResizing] = useState(null)

  const activeCols = customSize?.cols != null ? clampCols(customSize.cols) : clampCols(defaultCols)
  const activeHeight = customSize?.height != null ? clampHeight(customSize.height) : undefined
  const colSpanClass = COL_SPAN_CLASS[activeCols] || COL_SPAN_CLASS[4]

  const isDragging = dragState?.draggingId === id
  const isDropTarget = dragState?.overId === id && dragState?.draggingId !== id
  const isDraggable = (editMode || handleArmed) && !resizing

  const startResize = (e) => {
    e.preventDefault()
    e.stopPropagation()
    setHandleArmed(false)

    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const gridRect = el.parentElement?.getBoundingClientRect()
    const isRtl = window.getComputedStyle(el).direction === 'rtl'
    const colWidth = gridRect && gridRect.width > 0 ? gridRect.width / 12 : 90
    const startX = e.clientX
    const startY = e.clientY
    const startCols = activeCols
    const startHeight = rect.height || 180
    let latestCols = startCols
    let latestHeight = activeHeight

    setResizing({ cols: startCols, height: activeHeight })

    const onPointerMove = (moveEvt) => {
      const dx = isRtl ? (startX - moveEvt.clientX) : (moveEvt.clientX - startX)
      const dy = moveEvt.clientY - startY
      const colDelta = Math.round(dx / colWidth)
      latestCols = clampCols(startCols + colDelta)
      if (Math.abs(dy) > 8 || activeHeight != null) {
        latestHeight = clampHeight(startHeight + dy)
      }
      setResizing({ cols: latestCols, height: latestHeight })
    }

    const onPointerUp = () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      setResizing(null)
      onResize?.(id, {
        ...(latestCols !== clampCols(defaultCols) ? { cols: latestCols } : {}),
        ...(latestHeight != null ? { height: latestHeight } : {}),
      })
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  const displayCols = resizing ? resizing.cols : activeCols
  const displayHeight = resizing ? resizing.height : activeHeight

  return (
    <div
      ref={cardRef}
      data-overview-card={id}
      data-card-cols={displayCols}
      draggable={isDraggable}
      style={displayHeight != null ? { minHeight: `${displayHeight}px` } : undefined}
      onDragStart={(e) => {
        if (!isDraggable) {
          e.preventDefault()
          return
        }
        e.stopPropagation()
        e.dataTransfer.effectAllowed = 'move'
        try {
          e.dataTransfer.setData('text/plain', id)
        } catch {
          // ignore in jsdom
        }
        onDragStart?.(id)
      }}
      onDragOver={(e) => {
        if (!dragState?.draggingId) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        onDragOver?.(id)
      }}
      onDrop={(e) => {
        if (!dragState?.draggingId) return
        e.preventDefault()
        e.stopPropagation()
        setHandleArmed(false)
        onDrop?.(id)
      }}
      onDragEnd={(e) => {
        e.stopPropagation()
        setHandleArmed(false)
        onDragEnd?.()
      }}
      className={`group/drag relative transition-colors duration-200 rounded-[24px] ${colSpanClass} ${className} ${
        editMode ? 'cursor-grab active:cursor-grabbing ring-1 ring-dashed ring-emerald-500/35' : ''
      } ${
        isDragging ? 'opacity-45 scale-[0.985] ring-2 ring-emerald-500/60' : ''
      } ${
        isDropTarget ? 'ring-2 ring-emerald-400 shadow-[0_14px_38px_rgba(16,185,129,0.24)] -translate-y-0.5' : ''
      } ${
        resizing ? 'ring-2 ring-cyan-400/70 shadow-[0_14px_38px_rgba(6,182,212,0.2)] select-none' : ''
      }`}
    >
      {/* Drag Handle (top-left) */}
      <button
        type="button"
        aria-label={`جابه‌جایی ${label}`}
        title="برای تغییر جایگاه بکشید"
        onMouseEnter={() => setHandleArmed(true)}
        onMouseLeave={() => {
          if (!isDragging) setHandleArmed(false)
        }}
        onPointerDown={() => setHandleArmed(true)}
        onClick={(e) => e.stopPropagation()}
        className={`absolute ${handlePosition} z-20 p-1 rounded-lg border backdrop-blur-md cursor-grab active:cursor-grabbing transition-colors duration-150 ${
          editMode
            ? 'opacity-100 scale-100'
            : 'opacity-0 group-hover/drag:opacity-100 focus:opacity-100 scale-95 group-hover/drag:scale-100'
        } ${
          isDark
            ? 'bg-[var(--sr-bg-surface)]/90 border-white/15 text-slate-300 hover:text-emerald-400 hover:border-emerald-500/40 shadow-md'
            : 'bg-white/95 border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-400 shadow-sm'
        }`}
      >
        <GripVertical size={14} />
      </button>

      {/* Live resize dimension badge */}
      {resizing && (
        <div className="absolute bottom-8 left-2.5 z-30 px-2 py-0.5 rounded-md text-xs font-bold tabular-nums bg-cyan-500 text-slate-950 shadow-md pointer-events-none">
          {resizing.cols} از ۱۲ ستون{resizing.height ? ` · ${resizing.height}px` : ''}
        </div>
      )}

      {/* Resize Handle (bottom-left) */}
      <button
        type="button"
        aria-label={`تغییر اندازه ${label}`}
        title="برای تغییر اندازه بکشید (دابل‌کلیک برای بازنشانی)"
        onPointerDown={startResize}
        onDoubleClick={(e) => {
          e.stopPropagation()
          onResize?.(id, null)
        }}
        onClick={(e) => e.stopPropagation()}
        className={`hidden lg:flex items-center justify-center absolute bottom-1.5 left-1.5 z-20 w-5 h-5 rounded-md border backdrop-blur-md cursor-nesw-resize transition-colors duration-150 ${
          editMode || resizing
            ? 'opacity-100 scale-100'
            : 'opacity-0 group-hover/drag:opacity-100 focus:opacity-100 scale-95 group-hover/drag:scale-100'
        } ${
          isDark
            ? 'bg-[var(--sr-bg-surface)]/90 border-white/15 text-slate-300 hover:text-cyan-400 hover:border-cyan-500/40 shadow-md'
            : 'bg-white/95 border-slate-200 text-slate-500 hover:text-cyan-700 hover:border-cyan-400 shadow-sm'
        }`}
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
          <path d="M1 1L9 9M1 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {children}
    </div>
  )
}
