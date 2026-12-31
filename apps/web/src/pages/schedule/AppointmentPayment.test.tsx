import { AUTH_MESSAGES, PAYMENT_MESSAGES, RECEIPT_MESSAGES } from '@favo/shared'
import type { Appointment } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi } from '@/lib/api'
import { findToast } from '@/test/toast'
import { appointment } from './fixtures'
import { click, FAILURES, fill, OFFLINE, openAppointment } from './test-support'

const PENDING: Appointment = { ...appointment('2026-12-16T17:00:00.000Z', { id: 'a1', fee: '180.00' }), notes: null, revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 }
const PAID: Appointment = { ...PENDING, paymentStatus: 'paid', paidOn: '2026-12-14' }

// SPEC-007 · Set the fee and record the payment of an appointment
describe('AppointmentPage fee and payment', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-15T15:00:00Z'), shouldAdvanceTime: true })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('AC-1 · shows the fee in reais and "Pagamento pendente"', async () => {
    // Act
    await openAppointment({ ...PENDING, fee: '1180.00' })

    // Assert
    expect(screen.getByText('R$ 1.180,00')).toBeInTheDocument()
    expect(screen.getByText('Pagamento pendente')).toBeInTheDocument()
  })

  it.each([
    ['AC-3 · without a fee, says so', null, 'Valor não informado'],
    ['AC-13 · with the fee zero, says there is no charge', '0.00', 'Sem cobrança'],
  ])('%s, without a payment status', async (_, fee, text) => {
    // Act
    await openAppointment({ ...PENDING, fee })

    // Assert
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByText('Pagamento pendente')).not.toBeInTheDocument()
  })

  it.each([
    ['AC-12 · without a fee', null],
    ['AC-13 · with the fee zero', '0.00'],
  ])('%s, only the fee can be changed, not paid', async (_, fee) => {
    // Act
    await openAppointment({ ...PENDING, fee })

    // Assert
    expect(screen.queryByRole('button', { name: 'Marcar como pago' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Alterar valor' })).toBeInTheDocument()
  })

  it('AC-4 · changes the fee', async () => {
    // Arrange
    const changeFee = vi.spyOn(appointmentsApi, 'changeFee').mockResolvedValue({ appointment: { ...PENDING, fee: '200.00' }, changed: 1 })
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')
    fill('Valor (R$)', '200')

    // Act
    await click(user, 'Salvar valor')

    // Assert
    expect(await screen.findByText('Valor atualizado.')).toBeInTheDocument()
    expect(screen.getByText('R$ 200,00')).toBeInTheDocument()
    expect(changeFee).toHaveBeenCalledWith('a1', { fee: '200.00', scope: 'this' })
  })

  it('AC-5 · in a series, "Este e os seguintes" says how many changed', async () => {
    // Arrange
    const ofSeries = { ...PENDING, seriesId: 's1' }
    const changeFee = vi.spyOn(appointmentsApi, 'changeFee').mockResolvedValue({ appointment: { ...ofSeries, fee: '200.00' }, changed: 7 })
    const { user } = await openAppointment(ofSeries)
    await click(user, 'Alterar valor')
    fill('Valor (R$)', '200,00')
    await click(user, 'Salvar valor')

    // Act
    await click(user, 'Este e os seguintes')

    // Assert
    expect(await screen.findByText('Valor atualizado em 7 atendimentos.')).toBeInTheDocument()
    expect(changeFee).toHaveBeenCalledWith('a1', { fee: '200.00', scope: 'following' })
  })

  it('SPEC-029, AC-23 · undoing a payment with an issued receipt says that the receipt stays', async () => {
    // Arrange
    const undo = vi.spyOn(appointmentsApi, 'undoPayment').mockResolvedValue(PENDING)
    const { user } = await openAppointment({ ...PAID, receiptIssued: true })
    await click(user, 'Desfazer pagamento')
    const question = within(await screen.findByRole('alertdialog', { name: `Desfazer o pagamento de ${PAID.patientName}?` }))
    // Fails here without the warning
    question.getByText(RECEIPT_MESSAGES.undoIssued)

    // Act
    await user.click(question.getByRole('button', { name: 'Desfazer pagamento' }))

    // Assert
    await waitFor(() => expect(undo).toHaveBeenCalledWith('a1'))
  })

  it.each([
    ['with an issued receipt warns that it stays', true],
    ['without one says nothing about it', false],
  ])('SPEC-029, AC-23 · cancelling an appointment %s', async (_, receiptIssued) => {
    // Arrange
    const { user } = await openAppointment({ ...PAID, receiptIssued })

    // Act
    await click(user, 'Cancelar atendimento')

    // Assert
    const question = await screen.findByRole('alertdialog')
    expect(question.textContent?.includes(RECEIPT_MESSAGES.cancelIssued)).toBe(receiptIssued)
  })

  it.each([
    ['only in the following ones', false, 2, 'Dos atendimentos seguintes, 2 já têm recibo emitido.'],
    ['in one of the following ones', false, 1, 'Dos atendimentos seguintes, 1 já tem recibo emitido.'],
    ['in this one and in the following ones', true, 1, 'Este atendimento e 1 dos seguintes já têm recibo emitido.'],
  ])('SPEC-029, AC-23 · cancelling one of a series warns of the receipts issued %s', async (_, receiptIssued, followingReceiptsIssued, message) => {
    // Arrange
    const { user } = await openAppointment({ ...PAID, seriesId: 's1', receiptIssued, followingReceiptsIssued })

    // Act
    await click(user, 'Cancelar atendimento')

    // Assert
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(message)
  })

  it('AC-7 · a paid appointment does not offer to change the fee', async () => {
    // Act
    await openAppointment(PAID)

    // Assert
    expect(screen.queryByRole('button', { name: 'Alterar valor' })).not.toBeInTheDocument()
  })

  it('AC-7 · one paid elsewhere meanwhile closes the form and shows why', async () => {
    // Arrange
    const message = PAYMENT_MESSAGES.undoToChangeFee
    vi.spyOn(appointmentsApi, 'changeFee').mockRejectedValue(new ApiRequestError(409, message, { message }))
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue(PAID)

    // Act
    await click(user, 'Salvar valor')

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(await screen.findByText('Pago em 14/12/2026')).toBeInTheDocument()
    expect(screen.queryByLabelText('Valor (R$)')).not.toBeInTheDocument()
  })

  it('#170 · the refusal that closes the form gets the focus', async () => {
    // Arrange
    const message = PAYMENT_MESSAGES.undoToChangeFee
    vi.spyOn(appointmentsApi, 'changeFee').mockRejectedValue(new ApiRequestError(409, message, { message }))
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')

    // Act
    await click(user, 'Salvar valor')

    // Assert
    await waitFor(() => expect(screen.getByText(message)).toHaveFocus())
  })

  it.each(['Salvar valor', 'Voltar'])('#170 · "%s" closes the window and gives the focus back to the button that opened it', async (action) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'changeFee').mockResolvedValue({ appointment: PENDING, changed: 1 })
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')

    // Act
    await click(user, action)

    // Assert
    await waitFor(() => expect(screen.getByRole('button', { name: 'Alterar valor' })).toHaveFocus())
  })

  it('AC-8 · "Marcar como pago" asks the date, with today, before sending', async () => {
    // Arrange
    const pay = vi.spyOn(appointmentsApi, 'pay')
    const { user } = await openAppointment(PENDING)

    // Act
    await click(user, 'Marcar como pago')

    // Assert
    expect(screen.getByLabelText('Data do pagamento')).toHaveValue('15/12/2026')
    expect(pay).not.toHaveBeenCalled()
  })

  it('AC-9 · confirms the payment on the date chosen', async () => {
    // Arrange
    const pay = vi.spyOn(appointmentsApi, 'pay').mockResolvedValue(PAID)
    const { user } = await openAppointment(PENDING)
    await click(user, 'Marcar como pago')
    fill('Data do pagamento', '2026-12-14')

    // Act
    await click(user, 'Salvar pagamento')

    // Assert
    expect(await findToast('Pagamento registrado.')).toBeInTheDocument()
    expect(screen.getByText('Pago em 14/12/2026')).toBeInTheDocument()
    expect(pay).toHaveBeenCalledWith('a1', '2026-12-14')
  })

  it('AC-10 · undoes the payment after the confirmation', async () => {
    // Arrange
    const undo = vi.spyOn(appointmentsApi, 'undoPayment').mockResolvedValue(PENDING)
    const { user } = await openAppointment(PAID)
    await click(user, 'Desfazer pagamento')

    // Act
    await click(user, 'Desfazer pagamento')

    // Assert
    expect(await screen.findByText('Pagamento desfeito.')).toBeInTheDocument()
    expect(screen.getByText('Pagamento pendente')).toBeInTheDocument()
    expect(undo).toHaveBeenCalledWith('a1')
  })

  it('SPEC-023 AC-21 · undoing asks "Desfazer pagamento?"', async () => {
    // Arrange
    const { user } = await openAppointment(PAID)

    // Act
    await click(user, 'Desfazer pagamento')

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Desfazer pagamento?' })).toBeInTheDocument()
  })

  it.each([
    ['Marcar como pago', 'Salvar pagamento', 'pay'],
    ['Alterar valor', 'Salvar valor', 'changeFee'],
  ] as const)('SPEC-023 AC-20 · while "%s" saves, Esc does not close it, and the failure is told', async (open, submit, method) => {
    // Arrange
    let fail: (error: Error) => void = () => {}
    vi.spyOn(appointmentsApi, method).mockImplementation(() => new Promise<never>((_, reject) => (fail = reject)))
    const { user } = await openAppointment(PENDING)
    await click(user, open)
    await click(user, submit)
    await user.keyboard('{Escape}')

    // Act
    fail(OFFLINE)

    // Assert
    expect(await within(screen.getByRole('dialog', { name: open })).findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
  })

  it('SPEC-023 AC-20 · closing with a fee typed asks first', async () => {
    // Arrange
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')
    fill('Valor (R$)', '200,00')

    // Act
    await user.keyboard('{Escape}')

    // Assert
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('200,00')
  })

  it('AC-14 · a cancelled one that was paid shows "Cancelado" and no action', async () => {
    // Act
    await openAppointment({ ...PAID, status: 'cancelled', paymentStatus: 'cancelled' })

    // Assert
    expect(screen.getAllByText('Cancelado')).toHaveLength(2)
    expect(screen.queryByText(/Pago/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('AC-16 · shows the message under an invalid fee, keeps it and sends nothing', async () => {
    // Arrange
    const changeFee = vi.spyOn(appointmentsApi, 'changeFee')
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')
    fill('Valor (R$)', '100.000')

    // Act
    await click(user, 'Salvar valor')

    // Assert
    expect(screen.getByLabelText('Valor (R$)')).toHaveAccessibleDescription(PAYMENT_MESSAGES.fee)
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('100.000')
    expect(changeFee).not.toHaveBeenCalled()
  })

  it.each([[''], ['2026-12-16']])('AC-17 · refuses the payment date "%s"', async (date) => {
    // Arrange
    const pay = vi.spyOn(appointmentsApi, 'pay')
    const { user } = await openAppointment(PENDING)
    await click(user, 'Marcar como pago')
    fill('Data do pagamento', date)

    // Act
    await click(user, 'Salvar pagamento')

    // Assert
    expect(screen.getByLabelText('Data do pagamento')).toHaveAccessibleDescription(PAYMENT_MESSAGES.paidOn)
    expect(pay).not.toHaveBeenCalled()
  })

  it('AC-18 · in Lisbon, "today" is still the day in Brasília', async () => {
    // Arrange
    vi.stubEnv('TZ', 'Europe/Lisbon')
    vi.setSystemTime(new Date('2026-12-16T01:00:00Z'))
    const { user } = await openAppointment(PENDING)

    // Act
    await click(user, 'Marcar como pago')

    // Assert
    expect(screen.getByLabelText('Data do pagamento')).toHaveValue('15/12/2026')
  })

  it.each(FAILURES)('AC-22 · %s while saving the fee keeps what was typed', async (_, failure) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'changeFee').mockRejectedValue(failure)
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')
    fill('Valor (R$)', '200')

    // Act
    await click(user, 'Salvar valor')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('200')
    expect(screen.getByText('R$ 180,00')).toBeInTheDocument()
  })

  it('#64 · without a connection, saving the fee fails at once', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'changeFee').mockRejectedValue(OFFLINE)
    const { user } = await openAppointment(PENDING)
    await click(user, 'Alterar valor')
    fill('Valor (R$)', '200')
    onlineManager.setOnline(false)

    // Act
    await click(user, 'Salvar valor')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('200')
  })

  it.each(FAILURES)('AC-22 · %s while paying keeps the date and the appointment pending', async (_, failure) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'pay').mockRejectedValue(failure)
    const { user } = await openAppointment(PENDING)
    await click(user, 'Marcar como pago')
    fill('Data do pagamento', '2026-12-14')

    // Act
    await click(user, 'Salvar pagamento')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByLabelText('Data do pagamento')).toHaveValue('14/12/2026')
    expect(screen.getByText('Pagamento pendente')).toBeInTheDocument()
  })

  it('AC-22 · a failure while undoing leaves the appointment paid', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'undoPayment').mockRejectedValue(OFFLINE)
    const { user } = await openAppointment(PAID)
    await click(user, 'Desfazer pagamento')

    // Act
    await click(user, 'Desfazer pagamento')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByText('Pago em 14/12/2026')).toBeInTheDocument()
  })

  it('SPEC-023, AC-20 · "Marcar como pago" says who, when and how much', async () => {
    // Arrange
    const { user } = await openAppointment(PENDING)

    // Act
    await click(user, 'Marcar como pago')

    // Assert
    expect(screen.getByRole('dialog', { name: 'Marcar como pago' })).toHaveAccessibleDescription('Maria Oliveira, 16/12/2026 às 14:00. R$ 180,00.')
  })

  it('SPEC-023, AC-20 · in a series, "Voltar" goes back to the amount typed and sends nothing', async () => {
    // Arrange
    const changeFee = vi.spyOn(appointmentsApi, 'changeFee')
    const { user } = await openAppointment({ ...PENDING, seriesId: 's1' })
    await click(user, 'Alterar valor')
    fill('Valor (R$)', '200')
    await click(user, 'Salvar valor')

    // Act
    await click(user, 'Voltar')

    // Assert
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('200')
    expect(changeFee).not.toHaveBeenCalled()
  })

  it('SPEC-023, AC-20 · after the payment, whose button is gone, the focus goes to the title', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'pay').mockResolvedValue(PAID)
    const { user } = await openAppointment(PENDING)
    await click(user, 'Marcar como pago')

    // Act
    await click(user, 'Salvar pagamento')

    // Assert
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Maria Oliveira' })).toHaveFocus())
  })
})
