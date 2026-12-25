import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AppearanceProvider } from '../AppearanceContext'
import { AnimatedNumber, BoardroomBar, ReturnsGravityRadar, VipObsidianSpotlight } from './Phase1Spatial'
import { BranchDuelModal, DailyBriefingCard, IranSpatialMap, TargetSimulatorCard } from './Phase2SpatialBI'
import { SavedViewsBar } from './Phase3Intelligence'

function wrap(ui) {
  return <AppearanceProvider>{ui}</AppearanceProvider>
}

describe('Phases 1, 2 & 3 Spatial & Intelligence Components', () => {
  it('renders AnimatedNumber and BoardroomBar with page switcher and exit', () => {
    const onSelect = vi.fn()
    const onExit = vi.fn()
    render(
      wrap(
        <>
          <div data-testid="num"><AnimatedNumber value={12500} /></div>
          <BoardroomBar active onSelectPage={onSelect} onExit={onExit} currentPage="overview" isAdmin />
        </>,
      ),
    )
    expect(screen.getByTestId('num').textContent).toBeTruthy()
    expect(screen.queryByText('چرخش ۳۰ث')).toBeNull()
    fireEvent.click(screen.getByText('تارگت و بودجه'))
    expect(onSelect).toHaveBeenCalledWith('target')
    fireEvent.click(screen.getByRole('button', { name: 'خروج از حالت ارائه' }))
    expect(onExit).toHaveBeenCalled()
  })

  it('renders ReturnsGravityRadar and triggers reason filter', () => {
    const onSelectReason = vi.fn()
    render(
      wrap(
        <ReturnsGravityRadar
          summary={{
            total: { rial: 1000000000 },
            by_reason: [{ reason: 'عدم حضور مشتری', rial: 600000000, count: 12 }],
          }}
          onSelectReason={onSelectReason}
        />,
      ),
    )
    fireEvent.click(screen.getByText('عدم حضور مشتری'))
    expect(onSelectReason).toHaveBeenCalledWith('عدم حضور مشتری')
  })

  it('renders VipObsidianSpotlight with at-risk alert ribbon', () => {
    const onFilterInactive = vi.fn()
    render(
      wrap(
        <VipObsidianSpotlight
          customers={[{ customer_code: 'C1', customer_name: 'هایپر طلایی', branch: 'تهران', net_rial: 5000000000 }]}
          kpis={{ inactive_vips: 7 }}
          onFilterInactive={onFilterInactive}
        />,
      ),
    )
    expect(screen.getByText('هایپر طلایی')).toBeInTheDocument()
    fireEvent.click(screen.getByText('مشاهده راکدهای VIP'))
    expect(onFilterInactive).toHaveBeenCalled()
  })

  it('renders Phase 2 IranSpatialMap, TargetSimulatorCard, DailyBriefingCard, and BranchDuelModal', () => {
    const onNav = vi.fn()
    render(
      wrap(
        <>
          <IranSpatialMap rows={[{ branch: 'تهران', sum_rial_vat: 9000000000, sum_qty: 1200, customers: 400, invoices: 900 }]} />
          <TargetSimulatorCard summary={{ target_rial: 10000000000, actual_rial: 6000000000, elapsed_working_days: 15, working_days: 25 }} />
          <DailyBriefingCard overview={{ sum_rial_vat: 9000000000, customers: 400 }} onNavigate={onNav} />
          <BranchDuelModal
            open
            onClose={() => {}}
            rows={[
              { branch: 'تهران', sum_rial_vat: 9000000000, sum_qty: 1200, customers: 400, invoices: 900 },
              { branch: 'اصفهان', sum_rial_vat: 4500000000, sum_qty: 600, customers: 220, invoices: 450 },
            ]}
          />
        </>,
      ),
    )
    expect(screen.getByText('نقشه فضایی نبض شعب و مناطق ایران')).toBeInTheDocument()
    fireEvent.click(screen.getByText('باز کردن شبیه‌ساز'))
    expect(screen.getByText('تغییر سرعت فروش روزانه باقی‌مانده')).toBeInTheDocument()
    expect(screen.getByText('مقایسه‌گر دوئل شعب')).toBeInTheDocument()
  })

  it('uses reported working days and rejects missing or invalid inputs in the target simulator', () => {
    const summary = { target_rial: 10000000000, actual_rial: 6000000000 }
    const { rerender } = render(wrap(<TargetSimulatorCard summary={summary} />))
    expect(screen.getByRole('status')).toHaveTextContent('در دسترس نیست')
    rerender(wrap(<TargetSimulatorCard summary={summary} elapsedWorkingDays={13} workingDays={26} />))
    expect(screen.getByText(/۱۳ روز کاری باقی‌مانده/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('باز کردن شبیه‌ساز'))
    expect(screen.getAllByText(/۱۲۰٪/)).toHaveLength(2)
    expect(screen.queryByText('کاهش نرخ مرجوعی')).not.toBeInTheDocument()
    rerender(wrap(<TargetSimulatorCard summary={summary} elapsedWorkingDays={27} workingDays={26} />))
    expect(screen.getByRole('status')).toHaveTextContent('در دسترس نیست')
  })

  it('saves and applies views in SavedViewsBar', () => {
    const onApply = vi.fn()
    render(
      wrap(
        <SavedViewsBar username="tester" core="kg" page="overview" month="140508" dims={{ branch: 'تهران' }} onApplyView={onApply} />,
      ),
    )
    fireEvent.click(screen.getByText('ذخیره نمای فعلی'))
    fireEvent.click(screen.getByText('تهران · 140508'))
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ page: 'overview', month: '140508' }))
  })
})
