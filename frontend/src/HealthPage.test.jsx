import { render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import { HealthPage } from './HealthPage'

vi.mock('./api', () => ({
  get: vi.fn(() => new Promise(() => {})),
  send: vi.fn(),
  postJson: vi.fn(),
  postForm: vi.fn(),
}))

describe('historical reconciliation', () => {
  const health = { status: 'ready', consolidation: {
    badge_text: 'صحت داده‌های فعلی دوباره بررسی نشده است', last_cutoff: '1405/08/24',
    sales_vat_rial: 100, promo_rial: 20, returns_vat_rial: 10,
    verified_net_rial: 110, verified_invoices: 3,
  } }

  it('labels reference figures as historical rather than live verification', () => {
    render(<AppearanceProvider><HealthPage health={health} isAdmin /></AppearanceProvider>)
    expect(screen.getByText('مرجع تاریخی؛ نه تأیید زنده')).toBeInTheDocument()
    expect(screen.getByText(health.consolidation.badge_text)).toBeInTheDocument()
    expect(screen.queryByText(/تطابق زنده/)).not.toBeInTheDocument()
  })

  it('renders manual uploaded files section with latest dates per file', () => {
    const quality = {
      rows: 100,
      null_customer_code: 0,
      null_invoice_date: 0,
      negative_rows_non_return: 0,
      manual_uploads: [
        {
          file_name: 'customer.tsv',
          category: 'customers',
          label: 'اطلاعات مشتریان',
          row_count: 85619,
          loaded_at: '2026-11-28T05:11:08+00:00',
          file_exists: true,
          file_size: 38495845,
          file_mtime: '2026-11-28T05:11:00+00:00',
          status: 'loaded',
        },
        {
          file_name: 'ret_kg_14050904_0920.tsv',
          category: 'returns',
          label: 'فایل مرجوعی',
          row_count: 6875,
          loaded_at: '2026-11-25T05:50:36+00:00',
          file_exists: true,
          file_size: 2087213,
          file_mtime: '2026-11-25T05:50:30+00:00',
          status: 'loaded',
        },
      ],
    }
    render(<AppearanceProvider><HealthPage health={health} quality={quality} isAdmin /></AppearanceProvider>)
    expect(screen.getByText('وضعیت فایل‌های بارگزاری‌شده دستی')).toBeInTheDocument()
    expect(screen.getAllByText('customer.tsv').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('ret_kg_14050904_0920.tsv').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('اعمال‌شده').length).toBe(2)
  })

  it('renders diagnostic log export actions for admin users', () => {
    render(<AppearanceProvider><HealthPage health={health} isAdmin /></AppearanceProvider>)
    expect(screen.getByText('گزارش‌گیری و خروجی لاگ‌های عیب‌یابی سیستم')).toBeInTheDocument()
    expect(screen.getByText('دانلود گزارش کامل (.txt)')).toBeInTheDocument()
    expect(screen.getByText('دانلود خروجی (.json)')).toBeInTheDocument()
    expect(screen.getByText('ریستارت سرویس‌ها (sr-sync / sr-api)')).toBeInTheDocument()
  })

  it('shows service restart alert banner when service_alert needs_restart is true', () => {
    const quality = {
      rows: 100,
      null_customer_code: 0,
      null_invoice_date: 0,
      negative_rows_non_return: 0,
      manual_uploads: [],
      service_alert: {
        needs_restart: true,
        service: 'sr-sync',
        message: 'سرویس همگام‌سازی فایل‌ها (sr-sync) دچار خطا شده و نیاز به ریستارت دارد.',
        detail: 'Timed out waiting for write lock',
      },
    }
    render(<AppearanceProvider><HealthPage health={health} quality={quality} isAdmin /></AppearanceProvider>)
    expect(screen.getByText(quality.service_alert.message)).toBeInTheDocument()
    expect(screen.getByText('ریستارت سرویس‌ها')).toBeInTheDocument()
  })

  it('renders agent service status and model management section for admin users', async () => {
    render(<AppearanceProvider><HealthPage health={health} isAdmin /></AppearanceProvider>)
    expect(await screen.findByText('وضعیت سرویس ایجنت و مدیریت مدل‌ها')).toBeInTheDocument()
    expect(screen.getByText('بررسی زنده اتصال ایجنت')).toBeInTheDocument()
    expect(screen.getByText('ذخیره و اعمال تنظیمات')).toBeInTheDocument()
    expect(screen.getByText('افزودن مدل')).toBeInTheDocument()
  })

  it('renders business managers upload slot and mapping health summary', () => {
    const quality = {
      rows: 100,
      null_customer_code: 0,
      null_invoice_date: 0,
      negative_rows_non_return: 0,
      manual_uploads: [],
      business_managers_health: {
        loaded: true,
        total_rows: 18,
        managers_count: 9,
        product_groups_count: 18,
        unmapped_sales_groups: [],
        ad_group_unmapped: true,
        mapped_without_sales: [],
        managers: [{ name: 'امیرحسین شایسته', product_groups: ['بیسکوییت', 'دسر'] }],
      },
    }
    render(<AppearanceProvider><HealthPage health={health} quality={quality} isAdmin /></AppearanceProvider>)
    expect(screen.getByText('مدیر بیزینس.xlsx')).toBeInTheDocument()
    expect(screen.getByText('گزارش سلامت نگاشت مدیران بیزینس')).toBeInTheDocument()
    expect(screen.getByText('امیرحسین شایسته')).toBeInTheDocument()
  })

  it('renders separate chain target upload slot independently from capillary target', () => {
    const quality = {
      rows: 100,
      null_customer_code: 0,
      null_invoice_date: 0,
      negative_rows_non_return: 0,
      manual_uploads: [
        {
          file_name: 'target_ch_140509.tsv',
          category: 'targets_chain',
          label: 'تارگت ماهانه زنجیره‌ای',
          row_count: 52278,
          loaded_at: '2026-12-09T12:00:00+00:00',
          file_exists: true,
          file_size: 8500000,
          file_mtime: '2026-12-09T12:00:00+00:00',
          status: 'loaded',
        },
      ],
    }
    render(<AppearanceProvider><HealthPage health={health} quality={quality} isAdmin /></AppearanceProvider>)
    expect(screen.getByText('تارگت ماهانه مویرگی')).toBeInTheDocument()
    expect(screen.getAllByText('تارگت ماهانه زنجیره‌ای').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('انتخاب فایل‌های اکسل زنجیره')).toBeInTheDocument()
  })
})