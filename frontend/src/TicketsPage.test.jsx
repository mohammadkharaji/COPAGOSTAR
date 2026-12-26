import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import { TicketsPage } from './TicketsPage'

const ticketsPayload = {
  tickets: [
    {
      id: 42,
      subject: 'اختلاف آمار شعبه تهران',
      status: 'open',
      owner: 'ali.rezaei',
      created_at: '2026-12-25T10:00:00',
      updated_at: '2026-12-25T10:05:00',
      message_count: 1,
    },
  ],
}

const ticketDetailPayload = {
  id: 42,
  subject: 'اختلاف آمار شعبه تهران',
  status: 'open',
  owner: 'ali.rezaei',
  created_at: '2026-12-25T10:00:00',
  updated_at: '2026-12-25T10:05:00',
  messages: [
    { author: 'ali.rezaei', is_admin: false, body: 'لطفاً بررسی شود', created_at: '2026-12-25T10:00:00' },
  ],
}

beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const u = new URL(url, 'http://x')
    if (u.pathname === '/api/tickets/42') {
      return { ok: true, status: 200, json: async () => ticketDetailPayload }
    }
    return { ok: true, status: 200, json: async () => ticketsPayload }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('TicketsPage', () => {
  it('renders user ticket creation form, ticket list, and opens ticket thread', async () => {
    render(
      <AppearanceProvider>
        <TicketsPage isAdmin={false} />
      </AppearanceProvider>,
    )

    expect(screen.getByText('ثبت تیکت جدید')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('اختلاف آمار شعبه تهران')).toBeInTheDocument())

    fireEvent.click(screen.getByText('اختلاف آمار شعبه تهران'))
    await waitFor(() => expect(screen.getByText('لطفاً بررسی شود')).toBeInTheDocument())
  })

  it('hides new ticket creation form for admins', async () => {
    render(
      <AppearanceProvider>
        <TicketsPage isAdmin />
      </AppearanceProvider>,
    )

    expect(screen.queryByText('ثبت تیکت جدید')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByText('اختلاف آمار شعبه تهران')).toBeInTheDocument())
  })
})
