import { APPOINTMENT_MESSAGES, CARE_MESSAGES, MISSED_MESSAGES } from '@favo/shared'
import type { Appointment, Care } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi, careApi } from '@/lib/api'
import { contract, GOING_ON, NEW_CARE, NOW } from '@/pages/care/fixtures'
import { findToast } from '@/test/toast'
import { appointment, MARIA_ID } from './fixtures'
import { click, openAppointment } from './test-support'

const DONE: Appointment = { ...appointment('2026-12-14T12:00:00.000Z', { id: 'a1', fee: '180.00' }), notes: null, revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 }
const MISSED: Appointment = { ...DONE, missed: 'unnotified', revision: 2 }
const item = (label: string) => screen.getByText(label).nextElementSibling
const optionsOf = (dialog: HTMLElement) =>
  within(dialog)
    .getAllByRole('button')
    .map(({ textContent }) => textContent)

describe('SPEC-025 · missed session', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    vi.spyOn(careApi, 'get').mockResolvedValue(GOING_ON)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each<[string, Care, string, string[]]>([
    ['charges it', GOING_ON, 'No contrato, a falta sem aviso é cobrada.', ['Sem aviso, cobrar', 'Com aviso, não cobrar', 'Voltar']],
    [
      'does not charge it',
      { ...GOING_ON, contracts: [contract({ missedCharged: false })] },
      'No contrato, a falta sem aviso não é cobrada.',
      ['Sem aviso, cobrar', 'Sem aviso, não cobrar', 'Com aviso, não cobrar', 'Voltar'],
    ],
    ['does not exist', NEW_CARE, CARE_MESSAGES.noContract, ['Sem aviso, cobrar', 'Com aviso, não cobrar', 'Voltar']],
  ])('AC-10 · asks about the charge when the contract %s', async (_, care, text, options) => {
    // Arrange
    vi.mocked(careApi.get).mockResolvedValue(care)
    const { user } = await openAppointment(DONE)

    // Act
    await click(user, 'Paciente faltou')

    // Assert
    const dialog = screen.getByRole('alertdialog', { name: 'Maria Oliveira faltou?' })
    expect(await within(dialog).findByText(text)).toBeInTheDocument()
    expect(optionsOf(dialog)).toEqual(options)
  })

  it.each<[string, Partial<Appointment>]>([
    ['not started', { start: '2026-12-31T12:00:00.000Z' }],
    ['cancelled', { status: 'cancelled', paymentStatus: 'cancelled' }],
    ['with a progress note', { progressNoteId: 'n1' }],
  ])('AC-10 · is not offered for a session %s', async (_, changes) => {
    // Act
    await openAppointment({ ...DONE, ...changes })

    // Assert
    expect(screen.queryByRole('button', { name: 'Paciente faltou' })).not.toBeInTheDocument()
  })

  it('AC-11 · without notice and charged, stays pending and can only be undone', async () => {
    // Arrange
    const miss = vi.spyOn(appointmentsApi, 'miss').mockResolvedValue(MISSED)
    const { user } = await openAppointment(DONE)
    await click(user, 'Paciente faltou')

    // Act
    await click(user, 'Sem aviso, cobrar')

    // Assert
    expect(await findToast(MISSED_MESSAGES.saved)).toBeInTheDocument()
    expect(miss).toHaveBeenCalledWith('a1', { notified: false, charge: true })
    expect(item('Situação')).toHaveTextContent('Faltou sem aviso')
    expect(screen.getByRole('region', { name: 'Pagamento' })).toHaveTextContent('Pagamento pendente')
    expect(screen.getByRole('button', { name: 'Desfazer falta' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remarcar|Cancelar atendimento/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Escrever evolução' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver acompanhamento' })).toHaveAttribute('href', `/patients/${MARIA_ID}/care`)
  })

  it('AC-12 · with notice and not charged, there is nothing to pay', async () => {
    // Act
    await openAppointment({ ...MISSED, missed: 'notified', fee: '0.00' })

    // Assert
    expect(item('Situação')).toHaveTextContent('Faltou com aviso')
    expect(screen.getByRole('region', { name: 'Pagamento' })).toHaveTextContent('Sem cobrança')
    expect(screen.queryByRole('button', { name: 'Marcar como pago' })).not.toBeInTheDocument()
  })

  it('AC-13 · undoes the miss', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'undoMiss').mockResolvedValue(DONE)
    const { user } = await openAppointment(MISSED)

    // Act
    await click(user, 'Desfazer falta')

    // Assert
    expect(await findToast(MISSED_MESSAGES.undone)).toBeInTheDocument()
    expect(item('Situação')).toHaveTextContent('Agendado')
  })

  it('AC-14 · says why the API refused it', async () => {
    // Arrange
    const message = APPOINTMENT_MESSAGES.alreadyCancelled
    vi.spyOn(appointmentsApi, 'miss').mockRejectedValue(new ApiRequestError(409, message, { message }))
    const { user } = await openAppointment(DONE)
    await click(user, 'Paciente faltou')

    // Act
    await click(user, 'Com aviso, não cobrar')

    // Assert
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(message))
  })
})
