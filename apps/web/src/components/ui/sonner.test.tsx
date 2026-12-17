import { act, render, screen, waitFor, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { findToast } from '@/test/toast'
import { dismissNotices, notifySuccess, Toaster } from './sonner'

describe('Toaster', () => {
  afterEach(() => vi.restoreAllMocks())

  it('#89 · gives a long message more time to be read than a short one', () => {
    // Arrange
    const success = vi.spyOn(toast, 'success')

    // Act
    notifySuccess('Pagamento registrado.')
    notifySuccess('Correção salva. A versão anterior continua no histórico.')

    // Assert
    expect(success.mock.calls.map(([, options]) => options?.duration)).toEqual([5000, 8000])
  })

  it('#89 · shows a confirmation in the region "Avisos", which a screen reader announces', async () => {
    // Arrange
    render(<Toaster />)

    // Act
    act(() => notifySuccess('Evolução salva.'))

    // Assert
    expect(await findToast('Evolução salva.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: /^Avisos/ })).toHaveAttribute('aria-live', 'polite')
  })

  it('#89 · stays out of the printed page', async () => {
    // Arrange
    render(<Toaster />)

    // Act
    act(() => notifySuccess('Anamnese finalizada.'))

    // Assert
    const toast = await findToast('Anamnese finalizada.')
    expect(toast.closest('[data-sonner-toaster]')).toHaveClass('print:hidden')
  })

  it('#89 · dismissNotices takes the toasts away', async () => {
    // Arrange
    render(<Toaster />)
    act(() => notifySuccess('Conta reativada.'))
    await findToast('Conta reativada.')

    // Act
    act(() => dismissNotices())

    // Assert
    await waitFor(() => expect(within(screen.getByRole('region', { name: /^Avisos/ })).queryByText('Conta reativada.')).not.toBeInTheDocument())
  })
})
