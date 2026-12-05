import { useState, useCallback, useMemo } from 'react'
import { GripVertical } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'

export const OVERVIEW_LAYOUT_STORAGE_KEY = 'sr_overview_layout_v2'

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

function loadStoredOrder() {
  try {
    const raw = window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

function saveStoredOrder(order) {
  try {
    window.localStorage.setItem(OVERVIEW_LAYOUT_STORAGE_KEY, JSON.stringify(order))
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function useOverviewLayout(defaultOrder = []) {
  const [storedOrder, setStoredOrder] = useState(() => loadStoredOrder())
  const [editMode, setEditMode] = useState(false)
  const [dragState, setDragState] = useState({ draggingId: null, overId: null })

  const order = useMemo(
    () => reconcileOrder(storedOrder, defaultOrder),
    [storedOrder, defaultOrder],
  )

  const isCustomized = useMemo(() => {
    if (!Array.isArray(storedOrder) || storedOrder.length === 0) return false
    return order.length !== defaultOrder.length || order.some((id, idx) => id !== defaultOrder[idx])
  }, [storedOrder, order, defaultOrder])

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
        setStoredOrder((curr) => {
          const base = reconcileOrder(curr, defaultOrder)
          const next = reorderList(base, sourceId, targetId)
          saveStoredOrder(next)
          return next
        })
      }
      return { draggingId: null, overId: null }
    })
  }, [defaultOrder])

  const onDragEnd = useCallback(() => {
    setDragState({ draggingId: null, overId: null })
  }, [])

  const resetLayout = useCallback(() => {
    setStoredOrder(null)
    try {
      window.localStorage.removeItem(OVERVIEW_LAYOUT_STORAGE_KEY)
    } catch {
      // ignore
    }
  }, [])

  return {
    order,
    editMode,
    setEditMode,
    dragState,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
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
  editMode = false,
  className = '',
  handlePosition = 'top-2.5 left-2.5',
  label = 'کارت',
  children,
}) {
  const { isDark } = useAppearance()
  const [handleArmed, setHandleArmed] = useState(false)

  const isDragging = dragState?.draggingId === id
  const isDropTarget = dragState?.overId === id && dragState?.draggingId !== id
  const isDraggable = editMode || handleArmed

  return (
    <div
      data-overview-card={id}
      draggable={isDraggable}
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
      className={`group/drag relative transition-all duration-200 rounded-[24px] ${className} ${
        editMode ? 'cursor-grab active:cursor-grabbing ring-1 ring-dashed ring-emerald-500/35' : ''
      } ${
        isDragging ? 'opacity-45 scale-[0.985] ring-2 ring-emerald-500/60' : ''
      } ${
        isDropTarget ? 'ring-2 ring-emerald-400 shadow-[0_14px_38px_rgba(16,185,129,0.24)] -translate-y-0.5' : ''
      }`}
    >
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
        className={`absolute ${handlePosition} z-20 p-1 rounded-lg border backdrop-blur-md cursor-grab active:cursor-grabbing transition-all duration-150 ${
          editMode
            ? 'opacity-100 scale-100'
            : 'opacity-0 group-hover/drag:opacity-100 focus:opacity-100 scale-95 group-hover/drag:scale-100'
        } ${
          isDark
            ? 'bg-[#0F1412]/90 border-white/15 text-slate-300 hover:text-emerald-400 hover:border-emerald-500/40 shadow-md'
            : 'bg-white/95 border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-400 shadow-sm'
        }`}
      >
        <GripVertical size={14} />
      </button>
      {children}
    </div>
  )
}
