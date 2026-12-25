import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppearanceProvider } from '../AppearanceContext'
import { AnomalyRadarStrip } from './Phase3Intelligence'

const api = vi.hoisted(() => ({ anomalies: [] }))
vi.mock('../api', () => ({
  useApi: () => ({ data: { anomalies: api.anomalies } }),
  get: vi.fn(),
  postJson: vi.fn(),
  send: vi.fn(),
}))

describe('anomaly follow-up', () => {
  afterEach(() => { api.anomalies = [] })

  it('includes the anomaly measurements in an editable ticket draft', () => {
    api.anomalies = [{
      id: 'sales', kind: 'sales_drop', title: 'افت فروش تهران', branch: 'تهران',
      severity: 'high', date_key: '14050801', latest_rial: 100, baseline_rial: 200,
    }]
    const listener = vi.fn()
    window.addEventListener('sr-pin-ticket', listener)
    render(<AppearanceProvider><AnomalyRadarStrip core="kg" /></AppearanceProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'ثبت پیگیری' }))
    expect(listener).toHaveBeenCalledOnce()
    const draft = listener.mock.calls[0][0].detail
    expect(draft.subject).toContain('افت فروش تهران')
    expect(draft.body).toContain('کوپا گستر')
    expect(draft.body).toContain('14050801')
    expect(draft.body).toContain('۱۰۰ ریال')
    expect(draft.body).toContain('۲۰۰ ریال')
    window.removeEventListener('sr-pin-ticket', listener)
  })

  it('includes return rate and reference for chain sales', () => {
    api.anomalies = [{
      id: 'returns', kind: 'return_spike', title: 'مرجوعی', branch: 'رشت',
      severity: 'medium', metric_pct: 8, baseline_pct: 3,
    }]
    const listener = vi.fn()
    window.addEventListener('sr-pin-ticket', listener)
    render(<AppearanceProvider><AnomalyRadarStrip core="ch" /></AppearanceProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'ثبت پیگیری' }))
    const draft = listener.mock.calls[0][0].detail
    expect(draft.body).toContain('زنجیره‌ای')
    expect(draft.body).toContain('نرخ مرجوعی ۷ روز')
    expect(draft.body).toContain('میانگین')
    expect(draft.body).not.toContain('undefined')
    window.removeEventListener('sr-pin-ticket', listener)
  })
})
