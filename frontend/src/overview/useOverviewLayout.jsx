import { useState, useCallback, useMemo } from 'react'
import { GripVertical } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'

export const OVERVIEW_LAYOUT_STORAGE_KEY = 'sr_overview_layout_v1'

export const DEFAULT_SECTIONS = [
  'calendar',
  'hero_row',
  'branch_pace',
  'carton_section',
  'kpi_grid',
  'charts_row',
  'compare_row',
  'monthly_table',
]

export const DEFAULT_ROWS = {
  heroRow: ['hero_sales', 'forecast'],
  cartonRow: ['carton_hero', 'carton_forecast'],
  chartsRow: ['monthly_chart', 'sales_share'],
  compareRow: ['month_compare', 'daily_trend'],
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

function loadStoredLayout() {
  try {
    const raw = window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function saveStoredLayout(layout) {
  try {
    window.localStorage.setItem(OVERVIEW_LAYOUT_STORAGE_KEY, JSON.stringify(layout))
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function useOverviewLayout(cartonLabels = [], mainLabels = []) {
  const [stored, setStored] = useState(() => loadStoredLayout())
  const [editMode, setEditMode] = useState(false)
  const [dragState, setDragState] = useState({ group: null, draggingId: null, overId: null })

  const layout = useMemo(() => ({
    sections: reconcileOrder(stored.sections, DEFAULT_SECTIONS),
    heroRow: reconcileOrder(stored.heroRow, DEFAULT_ROWS.heroRow),
    cartonRow: reconcileOrder(stored.cartonRow, DEFAULT_ROWS.cartonRow),
    chartsRow: reconcileOrder(stored.chartsRow, DEFAULT_ROWS.chartsRow),
    compareRow: reconcileOrder(stored.compareRow, DEFAULT_ROWS.compareRow),
    cartonKpis: reconcileOrder(stored.cartonKpis, cartonLabels),
    mainKpis: reconcileOrder(stored.mainKpis, mainLabels),
  }), [stored, cartonLabels, mainLabels])

  const isCustomized = useMemo(() => {
    const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
    return (
      !eq(layout.sections, DEFAULT_SECTIONS) ||
      !eq(layout.heroRow, DEFAULT_ROWS.heroRow) ||
      !eq(layout.cartonRow, DEFAULT_ROWS.cartonRow) ||
      !eq(layout.chartsRow, DEFAULT_ROWS.chartsRow) ||
      !eq(layout.compareRow, DEFAULT_ROWS.compareRow) ||
      (cartonLabels.length > 0 && !eq(layout.cartonKpis, cartonLabels)) ||
      (mainLabels.length > 0 && !eq(layout.mainKpis, mainLabels))
    )
  }, [layout, cartonLabels, mainLabels])

  const onDragStart = useCallback((group, id) => {
    setDragState({ group, draggingId: id, overId: null })
  }, [])

  const onDragOver = useCallback((group, id) => {
    setDragState((prev) => {
      if (prev.group !== group || !prev.draggingId || prev.draggingId === id) return prev
      if (prev.overId === id) return prev
      return { ...prev, overId: id }
    })
  }, [])

  const onDrop = useCallback((group, targetId) => {
    setDragState((prev) => {
      if (prev.group === group && prev.draggingId && prev.draggingId !== targetId) {
        const sourceId = prev.draggingId
        setStored((curr) => {
          const base = {
            sections: reconcileOrder(curr.sections, DEFAULT_SECTIONS),
            heroRow: reconcileOrder(curr.heroRow, DEFAULT_ROWS.heroRow),
            cartonRow: reconcileOrder(curr.cartonRow, DEFAULT_ROWS.cartonRow),
            chartsRow: reconcileOrder(curr.chartsRow, DEFAULT_ROWS.chartsRow),
            compareRow: reconcileOrder(curr.compareRow, DEFAULT_ROWS.compareRow),
            cartonKpis: reconcileOrder(curr.cartonKpis, cartonLabels),
            mainKpis: reconcileOrder(curr.mainKpis, mainLabels),
          }
          const next = {
            ...base,
            [group]: reorderList(base[group] || [], sourceId, targetId),
          }
          saveStoredLayout(next)
          return next
        })
      }
      return { group: null, draggingId: null, overId: null }
    })
  }, [cartonLabels, mainLabels])

  const onDragEnd = useCallback(() => {
    setDragState({ group: null, draggingId: null, overId: null })
  }, [])

  const resetLayout = useCallback(() => {
    setStored({})
    try {
      window.localStorage.removeItem(OVERVIEW_LAYOUT_STORAGE_KEY)
    } catch {
      // ignore
    }
  }, [])

  return {
    layout,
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
  group,
  dragState,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  editMode = false,
  className = '',
  handlePosition = 'top-3 left-3',
  label = 'کارت',
  children,
}) {
  const { isDark } = useAppearance()
  const [handleArmed, setHandleArmed] = useState(false)

  const isDragging = dragState?.group === group && dragState?.draggingId === id
  const isDropTarget = dragState?.group === group && dragState?.overId === id && dragState?.draggingId !== id
  const isDraggable = editMode || handleArmed

  return (
    <div
      data-overview-card={id}
      data-drag-group={group}
      draggable={isDraggable}
      onDragStart={(e) => {
        if (!isDraggable) {
          e.preventDefault()
          return
        }
        e.stopPropagation()
        e.dataTransfer.effectAllowed = 'move'
        try {
          e.dataTransfer.setData('text/plain', `${group}:${id}`)
        } catch {
          // ignore in jsdom
        }
        onDragStart?.(group, id)
      }}
      onDragOver={(e) => {
        if (dragState?.group !== group) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
        onDragOver?.(group, id)
      }}
      onDrop={(e) => {
        if (dragState?.group !== group) return
        e.preventDefault()
        e.stopPropagation()
        setHandleArmed(false)
        onDrop?.(group, id)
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
            ? 'bg-[#0F1412]/85 border-white/15 text-slate-300 hover:text-emerald-400 hover:border-emerald-500/40 shadow-md'
            : 'bg-white/90 border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-400 shadow-sm'
        }`}
      >
        <GripVertical size={14} />
      </button>
      {children}
    </div>
  )
}
