import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import AdminPage from './AdminPage'

// The admin tabs each read `isDark` from useAppearance(); a missing call there threw
// "ReferenceError: isDark is not defined" and blanked the whole page, which a build never catches.
const payloads = {
  '/api/admin/options': {
    pages: ['overview', 'branch', 'supervisor', 'visitor', 'club_b2b', 'club_visitor', 'health'],
    admin_only_pages: ['health'],
    kg_only_pages: ['club_b2b', 'club_visitor', 'visitor'],
    shared_role_names: ['مدیرعامل', 'معاونت فروش', 'مدیر بیزینس'],
    cores: { kg: 'کوپا گستر', ch: 'زنجیره ای' },
    scope_modes: ['all', 'branch', 'office', 'supervisor'],
    chain_scope_modes: ['all', 'branch', 'supervisor'],
    branches: ['شعبه تهران', 'زنجیره ای آماده لذیذ'],
    supervisors: [
      { name: 'سرپرست مویرگی', branch: 'شعبه تهران' },
      { name: 'سرپرست زنجیره‌ای', branch: 'زنجیره ای آماده لذیذ' },
    ],
    offices: ['شعبه تهران|غرب'],
    scopes_by_core: {
      kg: {
        branches: ['شعبه تهران'],
        supervisors: [{ name: 'سرپرست مویرگی', branch: 'شعبه تهران' }],
        offices: ['شعبه تهران|غرب'],
      },
      ch: {
        branches: ['زنجیره ای آماده لذیذ'],
        supervisors: [{ name: 'سرپرست زنجیره‌ای', branch: 'زنجیره ای آماده لذیذ' }],
        offices: [],
      },
    },
  },
  '/api/admin/roles': [
    { id: 1, name: 'معاونت فروش', description: 'مشترک', pages: ['overview'], cores: ['kg', 'ch'], scope_mode: 'all', is_admin: false, user_count: 1 },
    { id: 2, name: 'مدیر شعبه', description: 'مویرگی', pages: ['overview'], cores: ['kg'], scope_mode: 'branch', is_admin: false, user_count: 1 },
    { id: 3, name: 'مدیر واحد زنجیره‌ای', description: 'زنجیره‌ای', pages: ['overview'], cores: ['ch'], scope_mode: 'branch', is_admin: false, user_count: 1 },
  ],
  '/api/admin/users': [
    { id: 10, username: 'kg.user', display_name: 'کاربر مویرگی', role_id: 2, role: 'مدیر شعبه', is_admin: false, cores: ['kg'], is_active: true, scope_mode: 'branch', branches: ['شعبه تهران'], supervisors: [], offices: [], business_managers: [] },
    { id: 11, username: 'ch.user', display_name: 'کاربر زنجیره‌ای', role_id: 3, role: 'مدیر واحد زنجیره‌ای', is_admin: false, cores: ['ch'], is_active: true, scope_mode: 'branch', branches: ['زنجیره ای آماده لذیذ'], supervisors: [], offices: [], business_managers: [] },
  ],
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
  '/api/admin/tour/stats': {
    active_users: 12,
    welcome_completed: 9,
    welcome_skipped: 2,
    welcome_completion_rate: 75.0,
    by_tour: [
      { tour_id: 'welcome', label: 'تور خوش‌آمدگویی سامانه', completed: 9, skipped: 2, in_progress: 1, total: 12 },
    ],
    recent: [
      { username: 'kg.user', display_name: 'کاربر مویرگی', tour_id: 'welcome', tour_label: 'تور خوش‌آمدگویی سامانه', status: 'completed', version: 1, last_step: 4, updated_at: '2026-12-14T10:00:00' },
    ],
  },
}

beforeAll(async () => {
  await Promise.all([
    import('./admin/NetworkSecurityTab'),
    import('./admin/ChainAccessTab'),
    import('./admin/AdminActivityTabs'),
    import('./admin/LoginAlertsTab'),
  ])
})

beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const path = new URL(url, 'http://x').pathname
    return { ok: true, status: 200, json: async () => payloads[path] ?? {} }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('AdminPage tabs render', () => {
  it('renders the users tab (default) with only kg/shared users and kg branches', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('kg.user')).toBeInTheDocument())
    expect(screen.queryByText('ch.user')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'کاربر جدید' }))
    const roleSelect = screen.getByRole('combobox')
    fireEvent.change(roleSelect, { target: { value: '2' } })
    expect(screen.getByRole('button', { name: 'شعبه تهران' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'زنجیره ای آماده لذیذ' })).not.toBeInTheDocument()
  })

  it('renders the audit tab and shows the device column', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /گزارش رویدادها/ }))
    await waitFor(() => expect(screen.getByText('گزارش رویدادها (Audit Logs)')).toBeInTheDocument())
    expect(screen.getByText('دستگاه')).toBeInTheDocument()
    const blockedRow = screen.getByText('login.blocked').closest('tr')
    expect(blockedRow.className).toContain('rose')
    expect(screen.getByText('شما در محدوده مجاز استفاده از داشبورد نیستید')).toBeInTheDocument()
  })

  it('renders the online users tab with MAC and domain columns', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /کاربران آنلاین/ }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'کاربران آنلاین' })).toBeInTheDocument())
    expect(screen.getByText('MAC دستگاه')).toBeInTheDocument()
    expect(screen.getByText('دامین')).toBeInTheDocument()
    expect(screen.getByText('AA:BB:CC:DD:EE:FF')).toBeInTheDocument()
    expect(screen.getByText('copagostar.local')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'افزودن به IP مجاز' })).toBeInTheDocument()
  })

  it('renders the network security tab with allowed IP ranges and blocklist', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /امنیت IP و دستگاه‌ها/ }))
    await waitFor(() => expect(screen.getByText('رنج‌های IP مجاز (IP Allowlist)')).toBeInTheDocument(), { timeout: 4000 })
    expect(await screen.findByText('192.168.1.0/24')).toBeInTheDocument()
    expect(screen.getByText('IPها و دستگاه‌های مسدودشده (Blocklist)')).toBeInTheDocument()
    expect(screen.getByText('10.0.0.99/32')).toBeInTheDocument()
  })

  it('renders the roles tab and shows updated permission groups without chain-only roles', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /نقش‌ها و دسترسی‌ها/ }))
    await waitFor(() => expect(screen.getByText('نقش جدید')).toBeInTheDocument())
    expect(screen.getByText('معاونت فروش')).toBeInTheDocument()
    expect(screen.getByText('مدیر شعبه')).toBeInTheDocument()
    expect(screen.queryByText('مدیر واحد زنجیره‌ای')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'نقش جدید' }))
    await waitFor(() => expect(screen.getByText('شعب، کالا و پارتو')).toBeInTheDocument())
    expect(screen.getByText('مشتریان و فاکتورها')).toBeInTheDocument()
    expect(screen.getByText('امکانات و پشتیبانی')).toBeInTheDocument()
    expect(screen.getAllByText('فقط مدیر').length).toBeGreaterThan(0)
  })

  it('renders the dedicated chain access tab with shared roles banner, chain roles, and chain users', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: /دسترسی‌های زنجیره‌ای/ }))
    await waitFor(() => expect(screen.getByText('دسترسی‌های مشترک (مویرگی و زنجیره‌ای)')).toBeInTheDocument(), { timeout: 4000 })

    expect(screen.getByText('نقش‌های فروش زنجیره‌ای')).toBeInTheDocument()
    expect(screen.getByText('کاربران فروش زنجیره‌ای')).toBeInTheDocument()
    expect(screen.getByText('معاونت فروش')).toBeInTheDocument()
    expect(await screen.findByText('ch.user')).toBeInTheDocument()
    expect(screen.queryByText('kg.user')).not.toBeInTheDocument()

    // New chain role hides kg-only pages (clubs, visitor) and omits office scope
    fireEvent.click(screen.getByRole('button', { name: 'نقش زنجیره‌ای جدید' }))
    await waitFor(() => expect(screen.getByText('سطوح دسترسی به منوهای فروش زنجیره‌ای')).toBeInTheDocument())
    expect(screen.queryByText('باشگاه‌ها')).not.toBeInTheDocument()
    expect(screen.queryByText('پروفایل ویزیتور')).not.toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'دفترهای تعیین‌شده' })).not.toBeInTheDocument()

    // New chain user lists only chain roles and ch branches
    fireEvent.click(screen.getByRole('button', { name: 'کاربر زنجیره‌ای جدید' }))
    const selects = screen.getAllByRole('combobox')
    const chainUserRoleSelect = selects[selects.length - 1]
    expect(chainUserRoleSelect).toHaveTextContent('مدیر واحد زنجیره‌ای')
    expect(chainUserRoleSelect).not.toHaveTextContent('مدیر شعبه')
    fireEvent.change(chainUserRoleSelect, { target: { value: '3' } })
    expect(screen.getByRole('button', { name: 'زنجیره ای آماده لذیذ' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'شعبه تهران' })).not.toBeInTheDocument()
  })

  it('renders the tour adoption tab with completion rate and breakdown', async () => {
    render(<AppearanceProvider><AdminPage /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('کاربران سامانه')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /تور آموزشی/ }))
    await waitFor(() => expect(screen.getByText('آمار و وضعیت تور آموزشی کاربران')).toBeInTheDocument())
    expect(screen.getByText('۷۵٪ تکمیل خوش‌آمدگویی')).toBeInTheDocument()
    expect(screen.getAllByText('تور خوش‌آمدگویی سامانه').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('کاربر مویرگی')).toBeInTheDocument()
  })
})
