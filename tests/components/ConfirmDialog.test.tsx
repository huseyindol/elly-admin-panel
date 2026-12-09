import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from '@/app/_components/ConfirmDialog'

vi.mock('@/app/_hooks', () => ({
  useAdminTheme: () => ({ isDarkMode: false }),
}))

function Harness({
  onConfirm = vi.fn(),
  isLoading = false,
}: {
  onConfirm?: () => void
  isLoading?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Aç
      </button>
      <ConfirmDialog
        isOpen={open}
        onClose={() => setOpen(false)}
        onConfirm={onConfirm}
        title="Silinsin mi?"
        message="Geri alınamaz."
        isLoading={isLoading}
      />
    </>
  )
}

describe('ConfirmDialog a11y', () => {
  it('role=dialog, aria-modal, başlık ve açıklama bağlı; odak İptal’de', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Aç' }))

    const dialog = screen.getByRole('dialog', { name: 'Silinsin mi?' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAccessibleDescription('Geri alınamaz.')
    expect(screen.getByRole('button', { name: 'İptal' })).toHaveFocus()
  })

  it('Esc kapatır ve odağı tetikleyiciye geri verir', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: 'Aç' })
    await user.click(trigger)
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(trigger).toHaveFocus()
  })

  it('Tab odağı diyalog içinde döndürür (odak tuzağı)', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Aç' }))

    const cancel = screen.getByRole('button', { name: 'İptal' })
    const confirm = screen.getByRole('button', { name: 'Sil' })
    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab()
    expect(cancel).toHaveFocus()
    await user.tab({ shift: true })
    expect(confirm).toHaveFocus()
  })

  it('düğmeler type=button; onay onConfirm çağırır', async () => {
    const onConfirm = vi.fn()
    const user = userEvent.setup()
    render(<Harness onConfirm={onConfirm} />)
    await user.click(screen.getByRole('button', { name: 'Aç' }))

    const confirm = screen.getByRole('button', { name: 'Sil' })
    expect(confirm).toHaveAttribute('type', 'button')
    expect(screen.getByRole('button', { name: 'İptal' })).toHaveAttribute(
      'type',
      'button',
    )
    await user.click(confirm)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('yükleniyorken Esc kapatmaz', async () => {
    const user = userEvent.setup()
    render(<Harness isLoading />)
    await user.click(screen.getByRole('button', { name: 'Aç' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
