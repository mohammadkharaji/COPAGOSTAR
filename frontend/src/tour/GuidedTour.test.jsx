import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import axe from 'axe-core'
import { AppearanceProvider } from '../AppearanceContext'
import GuidedTour, { WhatsNewModal } from './GuidedTour'
import HelpMenuButton from './HelpMenuButton'
import { getWelcomeSteps, PAGE_KB_MAP, PAGE_TOURS, TOUR_VERSIONS, WHATS_NEW_ITEMS } from './tourSteps'
import { NAV } from '../layout/navConfig'
import AppShell from '../shell/AppShell'
import KnowledgeBasePage from '../KnowledgeBasePage'
import * as apiMod from '../api'

function walkSrc(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkSrc(full, out)
    else if (/\.(js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(full)
  }
  return out
}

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
  vi.restoreAllMocks()
})

describe('3-Layer Guided Tour & Contextual Help System', () => {
  it('filters welcome steps dynamically by role, core, and viewport mode', () => {
    const execSteps = getWelcomeSteps({
      isRoleFocusedApp: false,
      core: 'kg',
      cores: { kg: 'کوپا گستر', ch: 'زنجیره‌ای' },
      allowedPages: ['overview', 'target', 'chat', 'knowledge_base'],
      isAdmin: true,
      isMobile: false,
    })
    expect(execSteps.some((s) => s.id === 'welcome-core')).toBe(true)
    expect(execSteps.some((s) => s.id === 'welcome-nav' && s.expandSidebar)).toBe(true)
    expect(execSteps.some((s) => s.id === 'welcome-copilot')).toBe(true)

    const visitorSteps = getWelcomeSteps({
      isRoleFocusedApp: true,
      core: 'kg',
      cores: { kg: 'کوپا گستر' },
      allowedPages: ['club_visitor', 'inactive'],
      isAdmin: false,
      isMobile: true,
    })
    expect(visitorSteps.map((s) => s.id)).toEqual([
      'focused-intro',
      'focused-rings',
      'focused-plan',
      'focused-help',
    ])
    expect(visitorSteps[0].title).toContain('ویزیتور')
  })

  it('auto-skips missing DOM targets, navigates RTL keyboard/buttons, emits sidebar expand event, and passes axe-core', async () => {
    const anchor = document.createElement('div')
    anchor.setAttribute('data-tour', 'present-target')
    anchor.getBoundingClientRect = () => ({ top: 80, left: 100, right: 260, bottom: 130, width: 160, height: 50 })
    document.body.appendChild(anchor)

    const sidebarAnchor = document.createElement('aside')
    sidebarAnchor.setAttribute('data-tour', 'sidebar-target')
    sidebarAnchor.getBoundingClientRect = () => ({ top: 20, left: 900, right: 1180, bottom: 700, width: 280, height: 680 })
    document.body.appendChild(sidebarAnchor)

    const sidebarEvents = []
    const onSidebar = (e) => sidebarEvents.push(Boolean(e?.detail?.expand))
    window.addEventListener('sr-tour-sidebar', onSidebar)

    const onComplete = vi.fn()
    const onSkip = vi.fn()
    const steps = [
      { id: 's1', selector: '[data-tour="present-target"]', title: 'گام اول', body: 'توضیح گام اول' },
      { id: 'missing', selector: '[data-tour="does-not-exist"]', title: 'گام غایب', body: 'نباید دیده شود' },
      { id: 's2', selector: '[data-tour="sidebar-target"]', title: 'گام دوم سایدبار', body: 'توضیح گام دوم', expandSidebar: true },
    ]

    const { container } = render(
      <AppearanceProvider>
        <GuidedTour
          open
          tourTitle="تور آزمایشی"
          steps={steps}
          onComplete={onComplete}
          onSkip={onSkip}
        />
      </AppearanceProvider>,
    )

    expect(screen.getByRole('dialog', { name: 'تور آزمایشی' })).toBeInTheDocument()
    expect(screen.getByText('گام اول')).toBeInTheDocument()
    expect(screen.queryByText('گام غایب')).not.toBeInTheDocument()
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80))
    })
    expect(await runAxe(container)).toEqual([])

    // ArrowLeft moves forward in RTL
    fireEvent.keyDown(document, { key: 'ArrowLeft' })
    expect(screen.getByText('گام دوم سایدبار')).toBeInTheDocument()
    expect(sidebarEvents).toContain(true)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 260))
    })

    // Finish tour
    fireEvent.click(screen.getByRole('button', { name: /پایان تور/ }))
    expect(onComplete).toHaveBeenCalledTimes(1)

    window.removeEventListener('sr-tour-sidebar', onSidebar)
    anchor.remove()
    sidebarAnchor.remove()
  })

  it('HelpMenuButton respects KB permission, opens page tour and What\'s New modal', async () => {
    const onStartWelcome = vi.fn()
    const onStartPageTour = vi.fn()
    const onOpenWhatsNew = vi.fn()
    const onOpenKbArticle = vi.fn()
    const onResetAllTours = vi.fn()

    const { rerender } = render(
      <AppearanceProvider>
        <HelpMenuButton
          page="target"
          canOpenKb
          onStartWelcome={onStartWelcome}
          onStartPageTour={onStartPageTour}
          onOpenWhatsNew={onOpenWhatsNew}
          onOpenKbArticle={onOpenKbArticle}
          onResetAllTours={onResetAllTours}
        />
      </AppearanceProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'راهنما و تور آموزشی' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByText('راهنمای بودجه و تارگت')).toBeInTheDocument()

    fireEvent.click(screen.getByText('راهنمای بودجه و تارگت'))
    expect(onStartPageTour).toHaveBeenCalledWith('target')

    fireEvent.click(screen.getByRole('button', { name: 'راهنما و تور آموزشی' }))
    fireEvent.click(screen.getByText(/زیرسیستم بودجه، تارگت/))
    expect(onOpenKbArticle).toHaveBeenCalledWith('target-and-returns')

    // When user lacks knowledge_base permission, KB entry is hidden
    rerender(
      <AppearanceProvider>
        <HelpMenuButton
          page="target"
          canOpenKb={false}
          onStartWelcome={onStartWelcome}
          onStartPageTour={onStartPageTour}
          onOpenWhatsNew={onOpenWhatsNew}
          onOpenKbArticle={onOpenKbArticle}
          onResetAllTours={onResetAllTours}
        />
      </AppearanceProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'راهنما و تور آموزشی' }))
    expect(screen.queryByText('پایگاه دانش')).not.toBeInTheDocument()
  })

  it('shows non-blocking welcome invite when /tour/state returns empty, then transitions to page micro-tip on dismiss', async () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: null })
    vi.spyOn(apiMod, 'get').mockResolvedValue({ username: 'ali', tours: {} })
    const postSpy = vi.spyOn(apiMod, 'postJson').mockResolvedValue({ ok: true })

    render(
      <AppearanceProvider>
        <AppShell
          page="overview"
          onNavigate={vi.fn()}
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
          setCore={vi.fn()}
          allowedPages={['overview', 'target', 'knowledge_base']}
          isAdmin={false}
          user="ali"
        >
          <div data-tour="overview-hero">hero</div>
        </AppShell>
      </AppearanceProvider>,
    )

    expect(await screen.findByText('آشنایی سریع با نبض فروش')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'فعلاً نه' }))

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith('/tour/state', expect.objectContaining({ tour_id: 'welcome', status: 'skipped' }))
    })
    expect(screen.getByText('راهنمای نمای کلی فروش')).toBeInTheDocument()
  })

  it('KnowledgeBasePage selects matching article when initialSlug is supplied', async () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({
      loading: false,
      error: null,
      data: {
        is_admin: false,
        categories: [{ id: 'overview', label: 'آشنایی' }, { id: 'clubs', label: 'تارگت' }],
        articles: [
          { id: 1, slug: 'system-overview', title: 'مقاله اول', category: 'overview', summary: 'خلاصه اول', content: 'متن اول', tags: [], updated_at: '' },
          { id: 2, slug: 'target-and-returns', title: 'راهنمای تارگت و مرجوعی', category: 'clubs', summary: 'خلاصه دوم', content: 'توضیح کامل Run Rate', tags: ['تارگت'], updated_at: '' },
        ],
      },
    })

    render(
      <AppearanceProvider>
        <KnowledgeBasePage isAdmin={false} initialSlug="target-and-returns" />
      </AppearanceProvider>,
    )

    expect(await screen.findByText('توضیح کامل Run Rate')).toBeInTheDocument()
  })

  it('WhatsNewModal renders highlights and closes on Escape', () => {
    const onClose = vi.fn()
    render(
      <AppearanceProvider>
        <WhatsNewModal open items={WHATS_NEW_ITEMS} onClose={onClose} onStartWelcome={vi.fn()} />
      </AppearanceProvider>,
    )
    expect(screen.getByText('تازه‌های سامانه نبض فروش')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('defines multi-step section tours, versions, KB links, and valid DOM data-tour anchors for all 29 menus', () => {
    const allMenuIds = [...NAV.map(([id]) => id), 'admin']
    expect(allMenuIds.length).toBe(29)

    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
    const anchors = new Set(walkSrc(srcRoot).flatMap((file) =>
      fs.readFileSync(file, 'utf8').match(/data-tour="[^"]+"/g) ?? []
    ))
    const seenStepIds = new Set()

    for (const id of allMenuIds) {
      const tour = PAGE_TOURS[id]
      expect(tour, `Missing PAGE_TOURS entry for menu "${id}"`).toBeTruthy()
      expect(tour.id).toBe(id)
      expect(tour.steps.length, `Tour "${id}" should cover multiple sections`).toBeGreaterThanOrEqual(2)
      expect(tour.steps[0].allowCenteredFallback, `First step of "${id}" should support fallback`).toBe(true)
      expect(TOUR_VERSIONS[id], `Missing TOUR_VERSIONS for "${id}"`).toBeGreaterThanOrEqual(1)
      expect(PAGE_KB_MAP[id]?.slug, `Missing PAGE_KB_MAP for "${id}"`).toBeTruthy()

      for (const step of tour.steps) {
        expect(seenStepIds.has(step.id), `Duplicate step id "${step.id}"`).toBe(false)
        seenStepIds.add(step.id)
        const matches = [...step.selector.matchAll(/\[data-tour="([^"]+)"\]/g)]
        expect(matches.length, `Step "${step.id}" must reference [data-tour="..."]`).toBeGreaterThanOrEqual(1)
        for (const m of matches) {
          const anchor = `data-tour="${m[1]}"`
          expect(anchors.has(anchor), `Anchor ${anchor} referenced by ${id}/${step.id} is missing in frontend/src`).toBe(true)
        }
      }
    }
  })
})
