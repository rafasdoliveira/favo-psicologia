import { APPOINTMENT_MESSAGES, AUTH_MESSAGES } from '@favo/shared'
import type { Appointment } from '@favo/shared'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { AppointmentPage } from './AppointmentPage'
import { appointment } from './fixtures'

const ONE: Appointment = { ...appointment('2027-01-06T17:00:00.000Z', { id: 'a1' }), notes: 'Trazer desenho' }
const OF_SERIES: Appointment = { ...ONE, seriesId: 's1' }
/** What the form sends when nothing is changed. */
const UNCHANGED = { date: '2027-01-06', time: '14:00', durationMinutes: 50, type: 'session', notes: 'Trazer desenho', scope: 'this', allowOverlap: false }
const FAILURES = [
  ['a network failure', new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })],
  ['a 500', new ApiRequestError(500, 'Internal', { message: 'Internal' })],
] as const

const CLASH = new ApiRequestError(409, APPOINTMENT_MESSAGES.overlap, {
  message: APPOINTMENT_MESSAGES.overlap,
  conflicts: [
    {
      start: '2027-01-07T18:00:00.000Z',
      appointment: { id: 'x', start: '2027-01-07T18:00:00.000Z', end: '2027-01-07T18:50:00.000Z', patientName: 'Pedro Reis' },
    },
  ],
})

async function open(data: Appointment) {
  vi.spyOn(appointmentsApi, 'get').mockResolvedValue(data)
  const view = renderAt('/schedule/a1', '/schedule/:id', <AppointmentPage />)
  await screen.findByRole('heading', { name: 'Maria Oliveira' })
  return view
}

type User = Awaited<ReturnType<typeof open>>['user']

const click = (user: User, name: string) => user.click(screen.getByRole('button', { name }))

/** Opens the form and moves the appointment to 2027-01-07 at 15:00, without saving. */
async function move(user: User) {
  await click(user, 'Remarcar')
  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2027-01-07' } })
  fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '15:00' } })
}

// SPEC-006 · Reschedule and cancel appointments
describe('AppointmentPage changes', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['AC-1', 'Somente este', 'this', 1, 'Atendimento atualizado.'],
    ['AC-2', 'Este e os seguintes', 'following', 7, '7 atendimentos atualizados.'],
  ] as const)('%s · "%s" sends the change with its scope and shows the result', async (_, choice, scope, changed, message) => {
    // Arrange
    const moved = { ...OF_SERIES, start: '2027-01-07T18:00:00.000Z', end: '2027-01-07T18:50:00.000Z' }
    const change = vi.spyOn(appointmentsApi, 'change').mockResolvedValue({ appointment: moved, changed })
    const { user } = await open(OF_SERIES)
    await move(user)
    await click(user, 'Salvar')

    // Act
    await click(user, choice)

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(change).toHaveBeenCalledWith('a1', { ...UNCHANGED, date: '2027-01-07', time: '15:00', scope })
    expect(screen.getByText('07/01/2027, 15:00–15:50')).toBeInTheDocument()
  })

  it('AC-4 · shows what the change clashes with', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'change').mockRejectedValue(CLASH)
    const { user } = await open(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByText('Este horário coincide com: 07/01/2027 15:00–15:50 · Pedro Reis.')).toBeInTheDocument()
  })

  it('AC-4 · "Salvar mesmo assim" sends the clashing change again with allowOverlap', async () => {
    // Arrange
    const change = vi.spyOn(appointmentsApi, 'change').mockRejectedValueOnce(CLASH).mockResolvedValueOnce({ appointment: ONE, changed: 1 })
    const { user } = await open(ONE)
    await move(user)
    await click(user, 'Salvar')
    await screen.findByRole('alertdialog')

    // Act
    await click(user, 'Salvar mesmo assim')

    // Assert
    expect(await screen.findByText('Atendimento atualizado.')).toBeInTheDocument()
    expect(change).toHaveBeenLastCalledWith('a1', { ...UNCHANGED, date: '2027-01-07', time: '15:00', allowOverlap: true })
  })

  it('AC-4 · a change after the warning closes it', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'change').mockRejectedValue(CLASH)
    const { user } = await open(ONE)
    await move(user)
    await click(user, 'Salvar')
    await screen.findByRole('alertdialog')

    // Act
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '16:00' } })

    // Assert
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Horário')).toHaveValue('16:00')
  })

  it.each([
    ['Cancelar somente este', 'this', 1, 'Atendimento cancelado.'],
    ['Cancelar este e os seguintes', 'following', 7, '7 atendimentos cancelados.'],
  ] as const)('AC-5 · "%s" cancels and shows the result', async (choice, scope, changed, message) => {
    // Arrange
    const cancel = vi.spyOn(appointmentsApi, 'cancel').mockResolvedValue({ appointment: { ...OF_SERIES, status: 'cancelled' }, changed })
    const { user } = await open(OF_SERIES)
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, choice)

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(cancel).toHaveBeenCalledWith('a1', scope)
    expect(screen.getByText('Cancelado')).toBeInTheDocument()
  })

  it('AC-5 · "Voltar" cancels nothing', async () => {
    // Arrange
    const cancel = vi.spyOn(appointmentsApi, 'cancel')
    const { user } = await open(ONE)
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, 'Voltar')

    // Assert
    expect(cancel).not.toHaveBeenCalled()
    expect(screen.getByText('Agendado')).toBeInTheDocument()
  })

  it('AC-7 · a cancelled appointment shows no edit or cancel button', async () => {
    // Act
    await open({ ...ONE, status: 'cancelled' })

    // Assert
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('AC-7 · one cancelled meanwhile shows the message and its new status', async () => {
    // Arrange
    const message = APPOINTMENT_MESSAGES.alreadyCancelled
    vi.spyOn(appointmentsApi, 'cancel').mockRejectedValue(new ApiRequestError(409, message, { message }))
    const { user } = await open(ONE)
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...ONE, status: 'cancelled' })
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, 'Cancelar somente este')

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(await screen.findByText('Cancelado')).toBeInTheDocument()
  })

  it('AC-7 · saving one cancelled meanwhile closes the form and shows the message', async () => {
    // Arrange
    const message = APPOINTMENT_MESSAGES.alreadyCancelled
    vi.spyOn(appointmentsApi, 'change').mockRejectedValue(new ApiRequestError(409, message, { message }))
    const { user } = await open(ONE)
    await move(user)
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...ONE, status: 'cancelled' })

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(await screen.findByText('Cancelado')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('AC-10 · shows the message under an invalid field and sends nothing', async () => {
    // Arrange
    const change = vi.spyOn(appointmentsApi, 'change')
    const { user } = await open(OF_SERIES)
    await click(user, 'Remarcar')
    fireEvent.change(screen.getByLabelText('Duração (minutos)'), { target: { value: '5' } })

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(screen.getByLabelText('Duração (minutos)')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.duration)
    expect(screen.getByLabelText('Duração (minutos)')).toHaveValue(5)
    expect(change).not.toHaveBeenCalled()
  })

  it('AC-11 · outside a series, saving does not ask about the following ones', async () => {
    // Arrange
    const change = vi.spyOn(appointmentsApi, 'change').mockResolvedValue({ appointment: ONE, changed: 1 })
    const { user } = await open(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    await waitFor(() => expect(change).toHaveBeenCalledWith('a1', expect.objectContaining({ scope: 'this' })))
    expect(screen.queryByRole('button', { name: 'Este e os seguintes' })).not.toBeInTheDocument()
  })

  it('AC-11 · outside a series, cancelling offers only this one', async () => {
    // Arrange
    const { user } = await open(ONE)

    // Act
    await click(user, 'Cancelar atendimento')

    // Assert
    const dialog = within(screen.getByRole('alertdialog'))
    expect(dialog.getByRole('button', { name: 'Cancelar somente este' })).toBeInTheDocument()
    expect(dialog.queryByRole('button', { name: 'Cancelar este e os seguintes' })).not.toBeInTheDocument()
  })

  it.each(FAILURES)('AC-14 · %s while saving keeps what was typed', async (_, failure) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'change').mockRejectedValue(failure)
    const { user } = await open(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByLabelText('Data')).toHaveValue('2027-01-07')
    expect(screen.getByLabelText('Horário')).toHaveValue('15:00')
  })

  it.each(FAILURES)('AC-14 · %s while cancelling leaves the appointment as it was', async (_, failure) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'cancel').mockRejectedValue(failure)
    const { user } = await open(ONE)
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, 'Cancelar somente este')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByText('Agendado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remarcar' })).toBeEnabled()
  })

  it('AC-14 · while the change is being saved, the form cannot be edited or closed', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'change').mockReturnValue(new Promise(() => {}))
    const { user } = await open(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByRole('button', { name: 'Salvando...' })).toBeDisabled()
    expect(screen.getByLabelText('Horário')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Voltar sem salvar' })).toBeDisabled()
  })

  it('AC-14 · a failure to load the appointment again keeps what was typed', async () => {
    // Arrange
    const { user, queryClient } = await open(ONE)
    await move(user)
    const get = vi.spyOn(appointmentsApi, 'get').mockClear().mockRejectedValue(new ApiRequestError(400, 'x', { message: 'x' }))

    // Act
    await act(async () => {
      await queryClient.invalidateQueries()
      // TanStack Query tells the screen in the next tick
      await new Promise((resolve) => setTimeout(resolve, 20))
    })

    // Assert
    expect(get).toHaveBeenCalled()
    expect(screen.getByLabelText('Horário')).toHaveValue('15:00')
  })
})
