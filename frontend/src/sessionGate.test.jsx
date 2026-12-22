import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { UNAUTHORIZED } from './api'

vi.mock('./LoginPage.jsx', () => ({
  default: ({ onSuccess }) => <button onClick={onSuccess}>Login</button>,
}))
vi.mock('./App.jsx', () => ({
  default: function Dashboard({ initialPrincipal, onLogout }) {
    const [selection, setSelection] = useState('')
    return <>
      <span>{initialPrincipal.user}:{initialPrincipal.branches[0]}</span>
      <input aria-label="selection" value={selection} onChange={e => setSelection(e.target.value)} />
      <button onClick={onLogout}>Logout</button>
    </>
  },
}))

it('remounts reports when permissions change, clears on signout and reacts to other tabs', async () => {
  let principal = { user: 'A', branches: ['east'] }
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => principal })))
  const root = document.createElement('div')
  root.id = 'root'
  document.body.appendChild(root)
  await act(async () => { await import('./main.jsx') })
  expect(await screen.findByText('A:east')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('selection'), { target: { value: 'old' } })
  principal = { user: 'A', branches: ['west'] }
  fireEvent.focus(window)
  expect(await screen.findByText('A:west')).toBeInTheDocument()
  expect(screen.getByLabelText('selection')).toHaveValue('')
  fireEvent.click(screen.getByText('Logout'))
  expect(await screen.findByText('Login')).toBeInTheDocument()
  fetch.mockClear()
  fireEvent.focus(window)
  expect(fetch).not.toHaveBeenCalled()
  principal = { user: 'B', branches: ['north'] }
  fireEvent.click(screen.getByText('Login'))
  expect(await screen.findByText('B:north')).toBeInTheDocument()
  principal = { user: 'C', branches: ['south'] }
  fireEvent(window, new StorageEvent('storage', { key: 'sr_session_changed', newValue: 'login:1' }))
  expect(await screen.findByText('C:south')).toBeInTheDocument()
  fireEvent(window, new Event(UNAUTHORIZED))
  await waitFor(() => expect(screen.getByText('Login')).toBeInTheDocument())
  vi.unstubAllGlobals()
})
