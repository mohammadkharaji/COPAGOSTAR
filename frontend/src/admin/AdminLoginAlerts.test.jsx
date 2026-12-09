import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppearanceProvider } from '../AppearanceContext'
import AdminLoginAlerts from './AdminLoginAlerts'
import LoginAlertsTab from './LoginAlertsTab'
import * as apiMod from '../api'

afterEach(() => vi.restoreAllMocks())

describe('AdminLoginAlerts', () => {
  it('renders nothing and performs zero API calls for non-admin users', () => {
    const getSpy = vi.spyOn(apiMod, 'get')
    const { container } = render(
      <AppearanceProvider>
        <AdminLoginAlerts currentUser="viewer1" onNavigate={vi.fn()} isAdmin={false} />
      </AppearanceProvider>,
    )
    expect(container.firstChild).toBeNull()
    expect(getSpy).not.toHaveBeenCalled()
  })

  it('loads recent login alerts for admin and opens popover with event details', async () => {
    vi.spyOn(apiMod, 'get').mockResolvedValue({
      latest_id: 42,
      config: { in_app_enabled: true, in_app_mode: 'all', ignore_self_admin_in_app: false },
      events: [
        {
          id: 42,
          ts: '2026-12-09T09:00:00',
          actor: 'manager1',
          role: 'مدیر شعبه',
          action: 'login',
          ip: '5.212.203.76',
          device: 'اندروید',
          severity: 'warn',
          reasons: ['new_device'],
        },
      ],
    })

    render(
      <AppearanceProvider>
        <AdminLoginAlerts currentUser="admin" onNavigate={vi.fn()} isAdmin />
      </AppearanceProvider>,
    )

    const bell = screen.getByLabelText('اعلان‌های ورود کاربران')
    await waitFor(() => expect(apiMod.get).toHaveBeenCalledWith('/admin/login-alerts', { since_id: 0, limit: 25 }))
    await act(async () => {
      fireEvent.click(bell)
    })

    expect(screen.getByText('manager1')).toBeInTheDocument()
    expect(screen.getByText('دستگاه جدید')).toBeInTheDocument()
    expect(screen.getByText('5.212.203.76')).toBeInTheDocument()
  })
})

describe('LoginAlertsTab', () => {
  it('renders SMTP and notification settings from API', async () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({
      loading: false,
      error: null,
      data: {
        in_app_enabled: true,
        in_app_mode: 'all',
        ignore_self_admin_in_app: false,
        email_enabled: true,
        email_mode: 'sensitive',
        email_recipients: ['sec@amadehlaziz.com'],
        smtp_host: 'smtp.amadehlaziz.com',
        smtp_port: 587,
        smtp_security: 'starttls',
        smtp_user: 'alerts@amadehlaziz.com',
        smtp_from: 'alerts@amadehlaziz.com',
        smtp_password_configured: true,
        smtp_password_masked: '••••',
        notify_on_admin_login: true,
        notify_on_new_device: true,
        notify_on_new_ip: true,
        notify_on_failed_lockout: true,
        notify_on_blocked: true,
        last_email_status: null,
      },
    })

    render(
      <AppearanceProvider>
        <LoginAlertsTab />
      </AppearanceProvider>,
    )

    expect(screen.getByText('تنظیمات اعلان‌های ورود و ارسال ایمیل')).toBeInTheDocument()
    expect(screen.getByDisplayValue('smtp.amadehlaziz.com')).toBeInTheDocument()
    expect(screen.getByDisplayValue('sec@amadehlaziz.com')).toBeInTheDocument()
  })
})
