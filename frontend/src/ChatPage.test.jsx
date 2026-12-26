import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import ChatPage from './ChatPage'

beforeEach(() => {
  global.fetch = vi.fn(async (url, opts) => {
    const u = new URL(url, 'http://x')
    if (u.pathname === '/api/chat/models') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          enabled: true,
          configured: true,
          default_model: 'deepseek-v4-pro',
          models: [{ id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro' }],
        }),
      }
    }
    if (u.pathname === '/api/chat' && opts?.method === 'POST') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          answer: 'فروش کل این ماه ۱۲۰ میلیارد ریال بوده است.',
          model: 'deepseek-v4-pro',
          sources: ['fact_sales'],
        }),
      }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('ChatPage', () => {
  it('loads models, renders starter questions, and submits a prompt', async () => {
    render(
      <AppearanceProvider>
        <ChatPage />
      </AppearanceProvider>,
    )

    await waitFor(() => expect(screen.getByText('خلاصه فروش کل چقدر است؟')).toBeInTheDocument())
    fireEvent.click(screen.getByText('خلاصه فروش کل چقدر است؟'))

    await waitFor(() => {
      expect(screen.getByText(/فروش کل این ماه ۱۲۰ میلیارد ریال/)).toBeInTheDocument()
    })
  })
})
