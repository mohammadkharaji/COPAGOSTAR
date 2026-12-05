import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import AdminPage from './AdminPage'

// The admin tabs each read `isDark` from useAppearance(); a missing call there threw
// "ReferenceError: isDark is not defined" and blanked the whole page, which a build never catches.
const payloads = {
  '/api/admin/options': { pages: [], cores: ['kg'], scope_modes: ['all'], branches: [], supervisors: [] },
  '/api/admin/roles': [],
  '/api/admin/users': [],
  '/api/admin/audit': { count: 2, limit: 50, offset: 0, rows: [
    { id: 1, ts: '2026-11-21T10:00:00', actor: 'admin', action: 'login', target_type: '', target: '',
      detail: { device: 'آیفون' }, ip: '127.0.0.1' },
    { id: 2, ts: '2026-11-21T10:05:00', actor: 'outsider', action: 'login.blocked', target_type: '', target: '',
      detail: { reason: 'شما در محدوده مجاز استفاده از داشبورد نیستید' }, ip: '5.5.5.5' },
  ] },
  '/api/admin/sessions': { online: 1, count: 1, rows: [
    { sid: 's1', username: 'admin', device: 'ویندوز', mac: 'AA:BB:CC:DD:EE:FF', domain: 'copagostar.local', ip: '192.168.1.10', device_id: 'dev-1', created_at: '2026-11-21T10:00:00', last_seen_at: '2026-11-21T10:05:00', active: true },
  ] },
  '/api/admin/network-security': {
    your_ip: '192.168.1.10',
    allowed_ranges: [{ id: 1, cidr: '192.168.1.0/24', label: 'دفتر مرکزی', is_active: true, updated_at: '2026-11-21T10:00:00' }],
    blocked: [{ id: 2, kind: 'ip', value: '10.0.0.99/32', label: 'مشکوک', blocked_by: 'admin', created_at: '2026-11-21T10:00:00' }],
  },
}

beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const path = new URL(url, 'http://x').pathname
    return { ok: true, status: 200, json: async () => payloads[path] ?? {} }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('AdminPage tabs render', () => {
  it('renders the users tab (default) without a ReferenceError', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
  })

  it('renders the audit tab and shows the device column', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    screen.getByRole('button', { name: /گزارش رویدادها/ }).click()
    await waitFor(() => expect(screen.getByText('گزارش رویدادها (Audit Logs)')).toBeInTheDocument())
    expect(screen.getByText('دستگاه')).toBeInTheDocument()
    const blockedRow = screen.getByText('login.blocked').closest('tr')
    expect(blockedRow.className).toContain('rose')
    expect(screen.getByText('شما در محدوده مجاز استفاده از داشبورد نیستید')).toBeInTheDocument()
  })

  it('renders the online users tab with MAC and domain columns', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    screen.getByRole('button', { name: /کاربران آنلاین/ }).click()
    await waitFor(() => expect(screen.getByText('کاربران آنلاین')).toBeInTheDocument())
    expect(screen.getByText('MAC دستگاه')).toBeInTheDocument()
    expect(screen.getByText('دامین')).toBeInTheDocument()
    expect(screen.getByText('AA:BB:CC:DD:EE:FF')).toBeInTheDocument()
    expect(screen.getByText('copagostar.local')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'افزودن به IP مجاز' })).toBeInTheDocument()
  })

  it('renders the network security tab with allowed IP ranges and blocklist', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    screen.getByRole('button', { name: /امنیت IP و دستگاه‌ها/ }).click()
    await waitFor(() => expect(screen.getByText('رنج‌های IP مجاز (IP Allowlist)')).toBeInTheDocument())
    expect(screen.getByText('192.168.1.0/24')).toBeInTheDocument()
    expect(screen.getByText('IPها و دستگاه‌های مسدودشده (Blocklist)')).toBeInTheDocument()
    expect(screen.getByText('10.0.0.99/32')).toBeInTheDocument()
  })

  it('renders the roles tab and shows updated permission groups', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    screen.getByRole('button', { name: /نقش‌ها و دسترسی‌ها/ }).click()
    await waitFor(() => expect(screen.getByText('نقش جدید')).toBeInTheDocument())
    screen.getByRole('button', { name: 'نقش جدید' }).click()
    await waitFor(() => expect(screen.getByText('شعب، کالا و پارتو')).toBeInTheDocument())
    expect(screen.getByText('مشتریان و فاکتورها')).toBeInTheDocument()
    expect(screen.getByText('امکانات و پشتیبانی')).toBeInTheDocument()
    expect(screen.getByText('فقط مدیر')).toBeInTheDocument()
  })
})
