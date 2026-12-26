import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ConfirmDialogHost, confirmDialog } from './ConfirmDialog'

describe('ConfirmDialog', () => {
  it('fails closed (false) when no host is mounted', async () => {
    await expect(confirmDialog('حذف شود؟')).resolves.toBe(false)
  })

  it('resolves true on confirm and false on cancel or Escape', async () => {
    render(<ConfirmDialogHost />)

    let p1
    act(() => {
      p1 = confirmDialog({ title: 'حذف کاربر', message: 'آیا کاربر حذف شود؟', confirmLabel: 'حذف', tone: 'danger' })
    })
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByText('حذف کاربر')).toBeInTheDocument()
    expect(screen.getByText('آیا کاربر حذف شود؟')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'حذف' }))
    await expect(p1).resolves.toBe(true)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    let p2
    act(() => {
      p2 = confirmDialog({ message: 'لغو با Escape' })
    })
    fireEvent.keyDown(window, { key: 'Escape' })
    await expect(p2).resolves.toBe(false)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()

    let p3
    act(() => {
      p3 = confirmDialog({ message: 'لغو با دکمه انصراف' })
    })
    fireEvent.click(screen.getByRole('button', { name: 'انصراف' }))
    await expect(p3).resolves.toBe(false)
  })
})
