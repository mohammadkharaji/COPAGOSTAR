import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AppearanceProvider } from '../AppearanceContext'
import { TierDigestPanel } from './TierDigestCards'
import { ScopePicker } from '../admin/rbacUi'

const sendMock = vi.fn()
const postJsonMock = vi.fn()
const getMock = vi.fn()

vi.mock('../api', () => ({
  get: (...args) => getMock(...args),
  postJson: (...args) => postJsonMock(...args),
  send: (...args) => sendMock(...args),
}))

const SYSTEM_USERS = [
  { id: 1, username: 'moshaver', display_name: 'سرکار خانم مشاور', email: 'moshaver@amadehlaziz.com', role: 'مدیر بیزینس', is_active: true },
  { id: 2, username: 'shafiee', display_name: 'شفیعی', email: 'shafiee@amadehlaziz.com', role: 'دستیار بیزینس', is_active: true },
  { id: 3, username: 'branch_mgr', display_name: 'مدیر شعبه مشهد', email: 'mashhad@amadehlaziz.com', role: 'مدیر شعبه', is_active: true },
]

const SYSTEM_ROLES = [
  { id: 1, name: 'مدیر بیزینس' },
  { id: 2, name: 'دستیار بیزینس' },
  { id: 3, name: 'مدیر شعبه' },
]

describe('TierDigestPanel — business_manager exclusions & searchable email select', () => {
  it('allows deleting and restoring auto-discovered RBAC recipients and displays product groups', () => {
    const initialConfig = {
      enabled: true,
      frequency: 'daily',
      schedule_hour: 8,
      core: 'kg',
      sections: ['kpi_summary', 'top_products'],
      top_n: 8,
      custom_note: '',
      auto_from_rbac: true,
      excluded_rbac_users: [],
      excluded_recipients: [],
      extra_recipients: [],
      available_targets: ['مهرناز مشاور', 'امیرحسین شایسته'],
      resolved_recipients: [
        {
          source: 'rbac',
          username: 'moshaver',
          display_name: 'سرکار خانم مشاور',
          role: 'مدیر بیزینس',
          email: 'moshaver@amadehlaziz.com',
          targets: ['مهرناز مشاور'],
          product_groups: ['توت سوییت'],
        },
        {
          source: 'rbac',
          username: 'shafiee',
          display_name: 'شفیعی',
          role: 'دستیار بیزینس',
          email: 'shafiee@amadehlaziz.com',
          targets: ['امیرحسین شایسته'],
          product_groups: ['بیسکوییت', 'دسر'],
        },
      ],
      missing_email_users: [],
    }

    render(
      <AppearanceProvider>
        <TierDigestPanel
          tier="business_manager"
          initialConfig={initialConfig}
          systemUsers={SYSTEM_USERS}
          systemRoles={SYSTEM_ROLES}
        />
      </AppearanceProvider>,
    )

    // Shows product groups per business manager
    expect(screen.getByText(/گروه‌های کالایی: توت سوییت/)).toBeInTheDocument()
    expect(screen.getByText(/گروه‌های کالایی: بیسکوییت، دسر/)).toBeInTheDocument()

    // Delete auto RBAC recipient
    fireEvent.click(screen.getByRole('button', { name: 'حذف گیرنده شفیعی' }))
    expect(screen.getByText(/حذف‌شده از ارسال خودکار/)).toBeInTheDocument()

    // Restore deleted RBAC recipient
    fireEvent.click(screen.getByRole('button', { name: 'بازگردانی شفیعی' }))
    expect(screen.queryByText(/حذف‌شده از ارسال خودکار/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'حذف گیرنده شفیعی' })).toBeInTheDocument()
  })

  it('filters searchable email dropdown by role and allows searching users', () => {
    const initialConfig = {
      enabled: true,
      frequency: 'daily',
      schedule_hour: 8,
      core: 'kg',
      sections: ['kpi_summary'],
      top_n: 8,
      custom_note: '',
      auto_from_rbac: true,
      excluded_rbac_users: [],
      excluded_recipients: [],
      extra_recipients: [],
      available_targets: ['مهرناز مشاور'],
      resolved_recipients: [],
      missing_email_users: [],
    }

    render(
      <AppearanceProvider>
        <TierDigestPanel
          tier="business_manager"
          initialConfig={initialConfig}
          systemUsers={SYSTEM_USERS}
          systemRoles={SYSTEM_ROLES}
        />
      </AppearanceProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'انتخاب ایمیل گیرنده دستی' }))

    // Default role filter for business_manager tier shows BM roles and hides branch manager
    expect(screen.getByText('moshaver@amadehlaziz.com')).toBeInTheDocument()
    expect(screen.getByText('shafiee@amadehlaziz.com')).toBeInTheDocument()
    expect(screen.queryByText('mashhad@amadehlaziz.com')).not.toBeInTheDocument()

    // Switching role filter to مدیر شعبه shows branch manager email
    fireEvent.change(screen.getByRole('combobox', { name: 'فیلتر بر اساس نقش کاربر' }), {
      target: { value: 'مدیر شعبه' },
    })
    expect(screen.getByText('mashhad@amadehlaziz.com')).toBeInTheDocument()
    expect(screen.queryByText('moshaver@amadehlaziz.com')).not.toBeInTheDocument()

    // Selecting user fills email trigger
    fireEvent.click(screen.getByRole('option', { name: /mashhad@amadehlaziz\.com/ }))
    expect(screen.getByRole('button', { name: 'انتخاب ایمیل گیرنده دستی' })).toHaveTextContent('mashhad@amadehlaziz.com')
  })
})

describe('ScopePicker — Regional Manager auto-branch selection', () => {
  it('auto-selects subordinate branches without showing branch checkboxes for مدیر ناحیه', () => {
    const onRegionalManager = vi.fn()
    const options = {
      branches: ['شعبه مشهد', 'شعبه بجنورد', 'شعبه تهران'],
      regional_managers: [
        { name: 'آقای شمال شرق', branches: ['شعبه مشهد', 'شعبه بجنورد'] },
      ],
      supervisors: [],
      offices: [],
    }

    render(
      <AppearanceProvider>
        <ScopePicker
          mode="branch"
          roleName="مدیر ناحیه"
          options={options}
          branches={[]}
          supervisors={[]}
          offices={[]}
          regionalManager=""
          onBranches={vi.fn()}
          onSupervisors={vi.fn()}
          onOffices={vi.fn()}
          onRegionalManager={onRegionalManager}
        />
      </AppearanceProvider>,
    )

    // No manual branch checkbox group rendered
    expect(screen.queryByRole('group', { name: 'شعبه‌ها' })).not.toBeInTheDocument()

    // Selecting regional manager auto-selects all subordinate branches
    fireEvent.change(screen.getByRole('combobox', { name: 'انتخاب مدیر ناحیه' }), {
      target: { value: 'آقای شمال شرق' },
    })
    expect(onRegionalManager).toHaveBeenCalledWith('آقای شمال شرق', ['شعبه مشهد', 'شعبه بجنورد'])
  })
})
