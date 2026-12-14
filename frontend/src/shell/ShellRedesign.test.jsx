import { fireEvent, render, screen, act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import { AppearanceProvider } from '../AppearanceContext'
import AppShell from './AppShell'
import DynamicIslandHeader from '../DynamicIslandHeader'
import * as apiMod from '../api'

async function runAxe(container) {
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: false },
    },
  })
  return results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
}

afterEach(() => {
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Phase 1 Shell Redesign: 68px Rail-First, Unified Header & Adaptive Role Shell', () => {
  it('defaults desktop sidebar to 68px rail, expands on hover without shifting placeholder, and supports pinning open', () => {
    vi.useFakeTimers()
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: null })
    const { container } = render(
      <AppearanceProvider>
        <AppShell
          page="overview"
          onNavigate={vi.fn()}
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
          setCore={vi.fn()}
          allowedPages={['overview', 'branch', 'target', 'inventory']}
          isAdmin
          user="exec_user"
        >
          <div>main content</div>
        </AppShell>
      </AppearanceProvider>,
    )

    const placeholder = container.querySelector('[data-sidebar-placeholder]')
    const sidebar = container.querySelector('[data-desktop-sidebar]')
    expect(placeholder.className).toContain('w-[68px]')
    expect(sidebar.getAttribute('data-rail-expanded')).toBe('false')
    expect(sidebar.getAttribute('data-rail-pinned')).toBe('false')

    // Hover expands the overlay rail after 150ms without widening placeholder
    fireEvent.mouseEnter(sidebar)
    act(() => {
      vi.advanceTimersByTime(170)
    })
    expect(sidebar.getAttribute('data-rail-expanded')).toBe('true')
    expect(placeholder.className).toContain('w-[68px]')

    // Pinning locks both rail and placeholder at w-72
    const pinOpenBtn = screen.getByRole('button', { name: 'ثابت کردن منو' })
    fireEvent.click(pinOpenBtn)
    expect(sidebar.getAttribute('data-rail-pinned')).toBe('true')
    expect(placeholder.className).toContain('w-72')
    expect(localStorage.getItem('sr_sidebar_pinned_open_v1')).toBe('1')
  })

  it('consolidates secondary header tools into the ابزارها dropdown menu', () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: null })
    const onOpenStory = vi.fn()
    const onToggleBoardroom = vi.fn()
    const onRefresh = vi.fn()
    render(
      <AppearanceProvider>
        <DynamicIslandHeader
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
          setCore={vi.fn()}
          lastDataDate="1405/09/16"
          syncState="ok"
          onRefresh={onRefresh}
          canSync
          onOpenCommand={vi.fn()}
          onOpenStory={onOpenStory}
          onToggleBoardroom={onToggleBoardroom}
          savedViewsContent={<div>saved-views-slot</div>}
        />
      </AppearanceProvider>,
    )

    // Secondary tools are hidden behind the ابزارها trigger until opened
    expect(screen.queryByText('مرور ۶۰ ثانیه‌ای نبض امروز')).toBeNull()
    const toolsBtn = screen.getByRole('button', { name: /ابزارها/ })
    fireEvent.click(toolsBtn)

    expect(screen.getByText('مرور ۶۰ ثانیه‌ای نبض امروز')).toBeInTheDocument()
    expect(screen.getByText('چگالی نمایش')).toBeInTheDocument()
    expect(screen.getByText('حالت ارائه هیئت‌مدیره')).toBeInTheDocument()
    expect(screen.getByText('saved-views-slot')).toBeInTheDocument()

    fireEvent.click(screen.getByText('مرور ۶۰ ثانیه‌ای نبض امروز'))
    expect(onOpenStory).toHaveBeenCalledTimes(1)
  })

  it('renders adaptive role-shaped focused app shell for visitor/B2B users without analytical sidebar', () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: null })
    const { container } = render(
      <AppearanceProvider>
        <AppShell
          page="club_visitor"
          onNavigate={vi.fn()}
          core="kg"
          cores={{ kg: 'کوپا گستر' }}
          setCore={vi.fn()}
          allowedPages={['club_visitor', 'inactive', 'knowledge_base']}
          isAdmin={false}
          user="visitor_101"
        >
          <div>visitor club app</div>
        </AppShell>
      </AppearanceProvider>,
    )

    expect(container.querySelector('[data-shell-mode="focused-app"]')).not.toBeNull()
    expect(container.querySelector('[data-desktop-sidebar]')).toBeNull()
    expect(container.querySelector('[data-focused-app-header]')).not.toBeNull()
    expect(container.querySelector('[data-mobile-dock]')).not.toBeNull()
  })

  it('has zero critical/serious axe violations in both analytics and focused-app modes across light and dark themes', async () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: null })
    for (const mode of ['dark', 'light']) {
      localStorage.setItem('copa_appearance_mode', mode)
      const { container: analyticsContainer, unmount: u1 } = render(
        <AppearanceProvider>
          <AppShell
            page="overview"
            onNavigate={vi.fn()}
            core="kg"
            cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
            setCore={vi.fn()}
            allowedPages={['overview', 'branch', 'target']}
            isAdmin={false}
            user="mgr1"
          >
            <section><h1>نمای کلی</h1></section>
          </AppShell>
        </AppearanceProvider>,
      )
      expect(await runAxe(analyticsContainer)).toEqual([])
      u1()

      const { container: focusedContainer, unmount: u2 } = render(
        <AppearanceProvider>
          <AppShell
            page="club_b2b"
            onNavigate={vi.fn()}
            core="kg"
            cores={{ kg: 'کوپا گستر' }}
            setCore={vi.fn()}
            allowedPages={['club_b2b', 'tickets', 'knowledge_base']}
            isAdmin={false}
            user="b2b_1"
          >
            <section><h1>باشگاه مشتریان</h1></section>
          </AppShell>
        </AppearanceProvider>,
      )
      expect(await runAxe(focusedContainer)).toEqual([])
      u2()
    }
  })
})
