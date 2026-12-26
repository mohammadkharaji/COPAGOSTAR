import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppearanceProvider } from '../AppearanceContext'
import * as apiMod from '../api'
import LiveTelemetryDrawer, { LiveTelemetryButton } from './LiveTelemetryDrawer'
import { FocusLensModal, FocusLensTrigger } from '../components/CardFocusLens'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'
import BoardPackModal from '../components/BoardPackModal'
import QuickTicketModal from '../components/QuickTicketModal'
import NotificationBell from './NotificationBell'
import { clearOfflineSnapshots, loadOfflineSnapshot, saveOfflineSnapshot } from '../lib/offlineCache'
import { useState } from 'react'

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  document.body.classList.remove('sr-printing-board-pack')
  document.body.style.overflow = ''
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function wrap(ui) {
  return render(<AppearanceProvider>{ui}</AppearanceProvider>)
}

describe('Phases 2–5: Telemetry Drawer, Focus Lens, Shortcuts, Board Pack, Tickets, Bell & Offline Cache', () => {
  it('LiveTelemetryDrawer opens via button and closes on Escape', () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: null })
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <LiveTelemetryButton open={open} onClick={() => setOpen(true)} anomalyCount={2} />
          <LiveTelemetryDrawer
            open={open}
            onClose={() => setOpen(false)}
            core="kg"
            onNavigate={vi.fn()}
          />
        </>
      )
    }

    wrap(<Harness />)
    expect(screen.queryByRole('dialog', { name: 'کشوی تله‌متری زنده' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /تله‌متری زنده/ }))
    expect(screen.getByRole('dialog', { name: 'کشوی تله‌متری زنده' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'کشوی تله‌متری زنده' })).toBeNull()
  })

  it('CardFocusLens opens modal portal on trigger click and closes on Escape', () => {
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <FocusLensTrigger expanded={open} onClick={() => setOpen(true)} />
          <FocusLensModal open={open} onClose={() => setOpen(false)} title="جدول ماهانه">
            <div>محتوای بزرگ‌نمایی</div>
          </FocusLensModal>
        </>
      )
    }

    wrap(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'بزرگ‌نمایی تمام‌صفحه' }))
    expect(screen.getByRole('dialog', { name: 'نمای تمام‌صفحه: جدول ماهانه' })).toBeTruthy()
    expect(screen.getByText('محتوای بزرگ‌نمایی')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('useKeyboardShortcuts navigates on G->T, ignores text inputs, and enforces RBAC allowedPages', () => {
    const onNavigate = vi.fn()
    renderHook(() => useKeyboardShortcuts({ allowedPages: ['overview', 'target'], onNavigate }))

    // Ignored inside an input
    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { code: 'KeyG' })
    fireEvent.keyDown(input, { code: 'KeyT' })
    expect(onNavigate).not.toHaveBeenCalled()
    input.remove()

    // Allowed chord G -> T
    fireEvent.keyDown(window, { code: 'KeyG' })
    fireEvent.keyDown(window, { code: 'KeyT' })
    expect(onNavigate).toHaveBeenCalledWith('target')

    // Disallowed chord G -> B (branch not in allowedPages)
    onNavigate.mockClear()
    fireEvent.keyDown(window, { code: 'KeyG' })
    fireEvent.keyDown(window, { code: 'KeyB' })
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('BoardPackModal renders Copa Gostar executive summary and triggers window.print', () => {
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => {})
    vi.spyOn(apiMod, 'useApi').mockImplementation((path) => {
      if (path === '/overview/bundle') {
        return {
          loading: false,
          error: null,
          data: {
            overview: { sum_rial_vat: 25e9, net_rial: 22e9, sum_qty_net: 1200, invoice_count: 85 },
            returns_summary: { available: true, total: { return_rial: 1.5e9, return_percent: 0.06 } },
            months: [{ year_month: '140508' }],
          },
        }
      }
      if (path === '/target') {
        return {
          loading: false,
          error: null,
          data: {
            summary: { target_rial: 20e9, sales_rial: 22e9, rial_pct: 1.1 },
            rows: [
              { key: 'تهران', label: 'تهران', target_rial: 10e9, sales_rial: 12e9, rial_pct: 1.2 },
              { key: 'شیراز', label: 'شیراز', target_rial: 10e9, sales_rial: 7e9, rial_pct: 0.7 },
            ],
          },
        }
      }
      return { loading: false, error: null, data: null }
    })

    wrap(<BoardPackModal open onClose={vi.fn()} core="kg" coreName="کوپا گستر" month="140508" lastDataDate="1405/08/25" />)
    expect(screen.getAllByText('گزارش رسمی خلاصه عملکرد هیئت‌مدیره').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText(/تهران/).length).toBeGreaterThanOrEqual(1)

    fireEvent.click(screen.getByRole('button', { name: /چاپ \/ ذخیره PDF/ }))
    expect(printSpy).toHaveBeenCalledTimes(1)
  })

  it('QuickTicketModal prefills pin context and posts to /tickets', async () => {
    const sendSpy = vi.spyOn(apiMod, 'send').mockResolvedValue({ id: 77 })
    wrap(
      <QuickTicketModal
        payload={{ subject: 'افت فروش تهران', body: 'کاهش ۵۵ درصدی فروش روزانه', contextLabel: 'رادار ناهنجاری' }}
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('عنوان پیگیری').value).toBe('افت فروش تهران')
    fireEvent.click(screen.getByRole('button', { name: 'ثبت پیگیری' }))

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith(
        'POST',
        '/tickets',
        expect.objectContaining({ subject: 'افت فروش تهران' }),
      )
    })
    expect(await screen.findByText('پیگیری با موفقیت ثبت شد')).toBeTruthy()
  })

  it('keeps keyboard focus in the quick ticket dialog and restores the trigger', async () => {
    const trigger = document.createElement('button')
    document.body.appendChild(trigger)
    trigger.focus()
    const onClose = vi.fn()
    const view = wrap(<QuickTicketModal payload={{ subject: 'پیگیری' }} onClose={onClose} />)
    expect(document.activeElement).toBe(screen.getByLabelText('عنوان پیگیری'))
    const first = screen.getByRole('button', { name: 'بستن' })
    const last = screen.getByRole('button', { name: 'ثبت پیگیری' })
    first.focus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    trigger.focus()
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(document.activeElement).toBe(trigger)
    trigger.remove()
  })

  it('NotificationBell fetches milestones, tracks read state, and dispatches sr-pin-ticket', async () => {
    vi.spyOn(apiMod, 'get').mockResolvedValue({
      core: 'kg',
      count: 2,
      items: [
        {
          id: 'target:kg:140508:تهران:100',
          kind: 'target_milestone',
          severity: 'success',
          title: 'عبور شعبه تهران از مرز ۱۰۰٪ تارگت',
          detail: 'تحقق ۱۰۵٪',
          target_page: 'target',
        },
        {
          id: 'inv_low:kg:W1:P1',
          kind: 'inventory_low',
          severity: 'warning',
          title: 'هشدار کمبود موجودی: ویفر',
          detail: 'پوشش ۲ روز',
          target_page: 'inventory',
        },
      ],
    })

    const onNavigate = vi.fn()
    const pinHandler = vi.fn()
    window.addEventListener('sr-pin-ticket', pinHandler)

    wrap(<NotificationBell core="kg" user="ali" allowedPages={['overview', 'target', 'inventory']} onNavigate={onNavigate} />)
    const bellBtn = await screen.findByRole('button', { name: 'اعلان‌های نبض فروش' })
    await waitFor(() => {
      expect(bellBtn.querySelector('[data-notif-badge]')?.textContent).toBe('۲')
    })

    fireEvent.click(bellBtn)
    expect(await screen.findByRole('dialog', { name: 'نبض فروش و موجودی' })).toBeTruthy()

    const pinBtns = screen.getAllByRole('button', { name: 'ثبت پیگیری' })
    fireEvent.click(pinBtns[0])
    expect(pinHandler).toHaveBeenCalledTimes(1)

    // First item became read -> unread badge drops to 1
    await waitFor(() => {
      expect(bellBtn.querySelector('[data-notif-badge]')?.textContent).toBe('۱')
    })
    window.removeEventListener('sr-pin-ticket', pinHandler)
  })

  it('offlineCache stores snapshots in sessionStorage and wipes legacy localStorage entries', () => {
    localStorage.setItem('sr_offline_snap_v1:legacy', JSON.stringify({ savedAt: Date.now(), data: { old: true } }))
    saveOfflineSnapshot('visitor_team:default:latest', { code: 'V101', points: 42 })
    saveOfflineSnapshot('inactive:kg:60', { available: true, inactive_customers: 5 })

    expect(localStorage.getItem('sr_offline_snap_v1:visitor_team:default:latest')).toBeNull()
    expect(sessionStorage.getItem('sr_offline_snap_v1:visitor_team:default:latest')).toBeTruthy()
    expect(loadOfflineSnapshot('visitor_team:default:latest')?.data?.points).toBe(42)
    expect(loadOfflineSnapshot('inactive:kg:60')?.data?.inactive_customers).toBe(5)

    clearOfflineSnapshots()
    expect(loadOfflineSnapshot('visitor_team:default:latest')).toBeNull()
    expect(loadOfflineSnapshot('inactive:kg:60')).toBeNull()
    expect(localStorage.getItem('sr_offline_snap_v1:legacy')).toBeNull()
  })
})
