import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AppearanceProvider } from '../AppearanceContext'
import {
  CoreHorizonGlow,
  FloatingPodium,
  HolographicCollectorCard,
  IsometricWarehouseDeck,
  SpatialCommandPalette,
  SpatialTiltCard,
} from './AntigravityPrimitives'

function wrap(ui) {
  return <AppearanceProvider>{ui}</AppearanceProvider>
}

describe('AntigravityPrimitives', () => {
  it('renders SpatialTiltCard with glare CSS variable and children', () => {
    const { container } = render(
      wrap(
        <SpatialTiltCard glare="violet">
          <span>محتوای تستی</span>
        </SpatialTiltCard>,
      ),
    )
    expect(screen.getByText('محتوای تستی')).toBeInTheDocument()
    expect(container.querySelector('.ag-spatial-card')).toBeTruthy()
  })

  it('renders CoreHorizonGlow with active core data attribute', () => {
    const { container } = render(<CoreHorizonGlow core="ch" />)
    const el = container.querySelector('.ag-core-horizon')
    expect(el).toBeTruthy()
    expect(el.getAttribute('data-core')).toBe('ch')
  })

  it('renders IsometricWarehouseDeck and triggers warehouse selection on click', () => {
    const onSelect = vi.fn()
    render(
      wrap(
        <IsometricWarehouseDeck
          warehouses={[
            { warehouse_code: 'W1', warehouse_name: 'انبار مرکزی', warehouse_kind: 'central', sellable_carton: 1200, estimated_value_rial: 5000000000 },
            { warehouse_code: 'W2', warehouse_name: 'انبار تهران', warehouse_kind: 'branch', sellable_carton: 800, estimated_value_rial: 3000000000 },
          ]}
          selectedCode=""
          onSelect={onSelect}
        />,
      ),
    )
    const btn = screen.getByRole('button', { name: /انبار مرکزی/ })
    fireEvent.click(btn)
    expect(onSelect).toHaveBeenCalledWith('W1')
  })

  it('renders HolographicCollectorCard and FloatingPodium for top 3 visitors', () => {
    const onSelect = vi.fn()
    render(
      wrap(
        <>
          <HolographicCollectorCard title="Sales Power Club" subtitle="ویزیتور نمونه" rank={1} points={95} tier="طلایی" />
          <FloatingPodium
            rows={[
              { code: 'V1', name: 'علی رضایی', branch: 'تهران', rank_national: 1, total: 98.5 },
              { code: 'V2', name: 'سارا محمدی', branch: 'اصفهان', rank_national: 2, total: 92.1 },
              { code: 'V3', name: 'رضا کریمی', branch: 'شیراز', rank_national: 3, total: 88.4 },
            ]}
            onSelect={onSelect}
          />
        </>,
      ),
    )
    expect(screen.getByText('Sales Power Club')).toBeInTheDocument()
    expect(screen.getByText('قهرمان اول')).toBeInTheDocument()
    fireEvent.click(screen.getByText('علی رضایی'))
    expect(onSelect).toHaveBeenCalledWith('V1')
  })

  it('shows provisional_month score on FloatingPodium when completed total is zero', () => {
    render(
      wrap(
        <FloatingPodium
          rows={[
            { code: 'V1', name: 'نفر اول', branch: 'تهران', rank_national: null, total: 0, provisional_month: { month: '140509', score: 84.25 } },
            { code: 'V2', name: 'نفر دوم', branch: 'کرج', rank_national: null, total: 0, provisional_month: { month: '140509', score: 91.5 } },
            { code: 'V3', name: 'نفر سوم', branch: 'شیراز', rank_national: null, total: 0, provisional_month: { month: '140509', score: 77 } },
          ]}
        />,
      ),
    )
    expect(screen.getAllByText('امتیاز ماه جاری:')).toHaveLength(3)
    expect(screen.getByText('۹۱٫۵')).toBeInTheDocument()
  })

  it('filters and runs navigation in SpatialCommandPalette', () => {
    const onNavigate = vi.fn()
    const onClose = vi.fn()
    render(
      wrap(
        <SpatialCommandPalette
          open
          onClose={onClose}
          items={[
            { id: 'overview', label: 'نمای کلی' },
            { id: 'inventory', label: 'موجودی انبارها' },
          ]}
          onNavigate={onNavigate}
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
        />,
      ),
    )
    const input = screen.getByPlaceholderText(/جستجوی سریع صفحات/)
    fireEvent.change(input, { target: { value: 'انبار' } })
    fireEvent.click(screen.getByText('موجودی انبارها'))
    expect(onNavigate).toHaveBeenCalledWith('inventory')
    expect(onClose).toHaveBeenCalled()
  })
})
