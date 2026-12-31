import { APPOINTMENT_MESSAGES, AUTH_MESSAGES } from '@favo/shared'
import type { Appointment } from '@favo/shared'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi } from '@/lib/api'
import { appointment } from './fixtures'
import { click, FAILURES, fill, openAppointment, type User } from './test-support'

const ONE: Appointment = { ...appointment('2027-01-06T17:00:00.000Z', { id: 'a1' }), notes: 'Trazer desenho', revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 }
const OF_SERIES: Appointment = { ...ONE, seriesId: 's1' }
/** What the form sends when nothing is changed. */
const UNCHANGED = { date: '2027-01-06', time: '14:00', durationMinutes: 50, type: 'session', notes: 'Trazer desenho', scope: 'this', revision: 1, allowOverlap: false }

const CLASH = new ApiRequestError(409, APPOINTMENT_MESSAGES.overlap, {
  message: APPOINTMENT_MESSAGES.overlap,
  conflicts: [
    {
      start: '2027-01-07T18:00:00.000Z',
      appointment: { id: 'x', start: '2027-01-07T18:00:00.000Z', end: '2027-01-07T18:50:00.000Z', patientName: 'Pedro Reis' },
    },
  ],
})

const item = (label: string) => screen.getByText(label).nextElementSibling

/** Opens the form and moves the appointment to 2027-01-07 at 15:00, without saving. */
async function move(user: User) {
  await click(user, 'Remarcar')
  fill('Data', '2027-01-07')
  fill('Horário', '15:00')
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
    const { user } = await openAppointment(OF_SERIES)
    await move(user)
    await click(user, 'Salvar')

    // Act
    await click(user, choice)

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(change).toHaveBeenCalledWith('a1', { ...UNCHANGED, date: '2027-01-07', time: '15:00', scope })
    expect(screen.getByText(/Quinta, 7 de janeiro.*, das 15:00 às 15:50/)).toBeInTheDocument()
  })

  it('AC-4 · shows what the change clashes with', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'change').mockRejectedValue(CLASH)
    const { user } = await openAppointment(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByText('Este horário coincide com: 07/01/2027 15:00–15:50 · Pedro Reis.')).toBeInTheDocument()
  })

  it('AC-4 · "Salvar mesmo assim" sends the clashing change again with allowOverlap', async () => {
    // Arrange
    const change = vi.spyOn(appointmentsApi, 'change').mockRejectedValueOnce(CLASH).mockResolvedValueOnce({ appointment: ONE, changed: 1 })
    const { user } = await openAppointment(ONE)
    await move(user)
    await click(user, 'Salvar')
    await screen.findByRole('alertdialog')

    // Act
    await click(user, 'Salvar mesmo assim')

    // Assert
    expect(await screen.findByText('Atendimento atualizado.')).toBeInTheDocument()
    expect(change).toHaveBeenLastCalledWith('a1', { ...UNCHANGED, date: '2027-01-07', time: '15:00', allowOverlap: true })
  })

  it('SPEC-023, AC-14 · "Escolher outro horário" closes only the warning, and the time gets the focus', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'change').mockRejectedValue(CLASH)
    const { user } = await openAppointment(ONE)
    await move(user)
    await click(user, 'Salvar')
    await screen.findByRole('alertdialog')

    // Act
    await click(user, 'Escolher outro horário')

    // Assert
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Horário')).toHaveValue('15:00')
    await waitFor(() => expect(screen.getByLabelText('Horário')).toHaveFocus())
  })

  it.each([
    ['Cancelar somente este', 'this', 1, 'Atendimento cancelado.'],
    ['Cancelar este e os seguintes', 'following', 7, '7 atendimentos cancelados.'],
  ] as const)('AC-5 · "%s" cancels and shows the result', async (choice, scope, changed, message) => {
    // Arrange
    const cancel = vi.spyOn(appointmentsApi, 'cancel').mockResolvedValue({ appointment: { ...OF_SERIES, status: 'cancelled' }, changed })
    const { user } = await openAppointment(OF_SERIES)
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, choice)

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(cancel).toHaveBeenCalledWith('a1', scope)
    expect(item('Situação')).toHaveTextContent('Cancelado')
  })

  it('AC-5 · "Voltar" cancels nothing', async () => {
    // Arrange
    const cancel = vi.spyOn(appointmentsApi, 'cancel')
    const { user } = await openAppointment(ONE)
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, 'Voltar')

    // Assert
    expect(cancel).not.toHaveBeenCalled()
    expect(screen.getByText('Agendado')).toBeInTheDocument()
  })

  it('AC-7 · a cancelled appointment shows no edit or cancel button', async () => {
    // Act
    await openAppointment({ ...ONE, status: 'cancelled' })

    // Assert
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('AC-7 · one cancelled meanwhile shows the message and its new status', async () => {
    // Arrange
    const message = APPOINTMENT_MESSAGES.alreadyCancelled
    vi.spyOn(appointmentsApi, 'cancel').mockRejectedValue(new ApiRequestError(409, message, { message }))
    const { user } = await openAppointment(ONE)
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...ONE, status: 'cancelled' })
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, 'Cancelar somente este')

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(item('Situação')).toHaveTextContent('Cancelado'))
  })

  it('AC-7 · saving one cancelled meanwhile closes the form and shows the message', async () => {
    // Arrange
    const message = APPOINTMENT_MESSAGES.alreadyCancelled
    vi.spyOn(appointmentsApi, 'change').mockRejectedValue(new ApiRequestError(409, message, { message }))
    const { user } = await openAppointment(ONE)
    await move(user)
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...ONE, status: 'cancelled' })

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    await waitFor(() => expect(item('Situação')).toHaveTextContent('Cancelado'))
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  describe('#44 · changed in another tab or device since the form was opened', () => {
    const { outdated } = APPOINTMENT_MESSAGES
    const NEWER: Appointment = { ...ONE, start: '2027-01-06T19:00:00.000Z', end: '2027-01-06T19:50:00.000Z', notes: 'Sala 2', revision: 2 }

    /** Opens the form, types 15:00 on 2027-01-07 and has the save refused. */
    async function refusedSave() {
      const change = vi.spyOn(appointmentsApi, 'change').mockRejectedValueOnce(new ApiRequestError(409, outdated, { message: outdated }))
      const { user, queryClient } = await openAppointment(ONE)
      await move(user)
      vi.spyOn(appointmentsApi, 'get').mockResolvedValue(NEWER)
      await click(user, 'Salvar')
      const current = await screen.findByRole('region', { name: 'Dados atuais do atendimento' })
      return { user, queryClient, change, current }
    }

    it('#44 · shows the message and the current data, and keeps what was typed', async () => {
      // Act
      const { current } = await refusedSave()

      // Assert
      expect(screen.getByText(outdated)).toBeInTheDocument()
      expect(within(current).getByText('06/01/2027, 16:00–16:50')).toBeInTheDocument()
      expect(within(current).getByText('Sala 2')).toBeInTheDocument()
      expect(screen.getByLabelText('Data')).toHaveValue('07/01/2027')
      expect(screen.getByLabelText('Horário')).toHaveValue('15:00')
    })

    it('#44 · saving again, with the current data on the screen, goes over it', async () => {
      // Arrange
      const { user, change } = await refusedSave()
      change.mockResolvedValueOnce({ appointment: NEWER, changed: 1 })

      // Act
      await click(user, 'Salvar')

      // Assert
      expect(await screen.findByText('Atendimento atualizado.')).toBeInTheDocument()
      expect(change).toHaveBeenLastCalledWith('a1', { ...UNCHANGED, date: '2027-01-07', time: '15:00', notes: 'Sala 2', revision: 2 })
    })

    it('#44 · what was not typed takes the current value, so saving again does not undo it', async () => {
      // Arrange
      const change = vi.spyOn(appointmentsApi, 'change').mockRejectedValueOnce(new ApiRequestError(409, outdated, { message: outdated }))
      const { user } = await openAppointment(OF_SERIES)
      await click(user, 'Remarcar')
      fill('Observações', 'Só as observações')
      await click(user, 'Salvar')
      vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...NEWER, seriesId: 's1' })
      await click(user, 'Este e os seguintes')
      await screen.findByRole('region', { name: 'Dados atuais do atendimento' })
      change.mockResolvedValueOnce({ appointment: NEWER, changed: 7 })
      await click(user, 'Salvar')

      // Act
      await click(user, 'Este e os seguintes')

      // Assert
      expect(await screen.findByText('7 atendimentos atualizados.')).toBeInTheDocument()
      expect(change).toHaveBeenLastCalledWith('a1', { ...UNCHANGED, time: '16:00', notes: 'Só as observações', scope: 'following', revision: 2 })
    })

    it('#44 · a failure to load the current data offers to try again', async () => {
      // Arrange
      vi.spyOn(appointmentsApi, 'change').mockRejectedValueOnce(new ApiRequestError(409, outdated, { message: outdated }))
      const { user } = await openAppointment(ONE)
      await move(user)
      const get = vi.spyOn(appointmentsApi, 'get').mockRejectedValue(new ApiRequestError(400, 'x', { message: 'x' }))
      await click(user, 'Salvar')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
      get.mockResolvedValue(NEWER)

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByRole('region', { name: 'Dados atuais do atendimento' })).toBeInTheDocument()
      expect(screen.getByLabelText('Horário')).toHaveValue('15:00')
    })

    it('#44 · one more change after the current data was shown is refused again', async () => {
      // Arrange
      const { user, change, queryClient } = await refusedSave()
      vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...NEWER, revision: 3 })
      await act(async () => {
        await queryClient.invalidateQueries()
        // TanStack Query tells the screen in the next tick
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      change.mockResolvedValueOnce({ appointment: NEWER, changed: 1 })

      // Act
      await click(user, 'Salvar')

      // Assert
      await waitFor(() => expect(change).toHaveBeenLastCalledWith('a1', expect.objectContaining({ revision: 2 })))
    })

    it('#44 · the appointment loaded again behind the form does not make it look up to date', async () => {
      // Arrange
      const change = vi.spyOn(appointmentsApi, 'change').mockResolvedValue({ appointment: ONE, changed: 1 })
      const { user, queryClient } = await openAppointment(ONE)
      await move(user)
      vi.spyOn(appointmentsApi, 'get').mockResolvedValue(NEWER)
      await act(async () => {
        await queryClient.invalidateQueries()
        // TanStack Query tells the screen in the next tick
        await new Promise((resolve) => setTimeout(resolve, 20))
      })

      // Act
      await click(user, 'Salvar')

      // Assert
      await waitFor(() => expect(change).toHaveBeenCalledWith('a1', expect.objectContaining({ revision: 1 })))
    })
  })

  it('AC-10 · shows the message under an invalid field and sends nothing', async () => {
    // Arrange
    const change = vi.spyOn(appointmentsApi, 'change')
    const { user } = await openAppointment(OF_SERIES)
    await click(user, 'Remarcar')
    fill('Duração (minutos)', '5')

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
    const { user } = await openAppointment(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    await waitFor(() => expect(change).toHaveBeenCalledWith('a1', expect.objectContaining({ scope: 'this' })))
    expect(screen.queryByRole('button', { name: 'Este e os seguintes' })).not.toBeInTheDocument()
  })

  it('AC-11 · outside a series, cancelling offers only this one', async () => {
    // Arrange
    const { user } = await openAppointment(ONE)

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
    const { user } = await openAppointment(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByLabelText('Data')).toHaveValue('07/01/2027')
    expect(screen.getByLabelText('Horário')).toHaveValue('15:00')
  })

  it.each(FAILURES)('AC-14 · %s while cancelling leaves the appointment as it was', async (_, failure) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'cancel').mockRejectedValue(failure)
    const { user } = await openAppointment(ONE)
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
    const { user } = await openAppointment(ONE)
    await move(user)

    // Act
    await click(user, 'Salvar')

    // Assert
    expect(await screen.findByRole('button', { name: 'Salvando...' })).toBeDisabled()
    expect(screen.getByLabelText('Horário')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled()
  })

  it('AC-14 · a failure to load the appointment again keeps what was typed', async () => {
    // Arrange
    const { user, queryClient } = await openAppointment(ONE)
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

  it('SPEC-023, AC-15 · "Remarcar" opens a drawer that says who and when it is today', async () => {
    // Arrange
    const { user } = await openAppointment(ONE)

    // Act
    await click(user, 'Remarcar')

    // Assert
    const drawer = within(screen.getByRole('dialog', { name: 'Remarcar atendimento' }))
    expect(drawer.getByText('Maria Oliveira. Hoje está em 06/01/2027, às 14:00.')).toBeInTheDocument()
    expect(drawer.getByLabelText('Observações')).toHaveValue('Trazer desenho')
  })

  it('SPEC-023, AC-15 · closing with something typed asks first', async () => {
    // Arrange
    const { user } = await openAppointment(ONE)
    await move(user)

    // Act
    await click(user, 'Cancelar')

    // Assert
    expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
  })

  it('SPEC-023, AC-16 · in a series, "Voltar" sends nothing and goes back to the form', async () => {
    // Arrange
    const change = vi.spyOn(appointmentsApi, 'change')
    const { user } = await openAppointment(OF_SERIES)
    await move(user)
    await click(user, 'Salvar')
    // Fails here without the question
    within(screen.getByRole('alertdialog', { name: 'Remarcar atendimento' })).getByText('Este atendimento faz parte de uma série.')

    // Act
    await click(user, 'Voltar')

    // Assert
    expect(change).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Horário')).toHaveValue('15:00')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus())
  })

  it('SPEC-023, AC-21 · cancelling is confirmed in a red button', async () => {
    // Arrange
    const { user } = await openAppointment(OF_SERIES)

    // Act
    await click(user, 'Cancelar atendimento')

    // Assert
    expect(screen.getByRole('button', { name: 'Cancelar somente este' })).toHaveClass('bg-danger')
  })

  it('SPEC-023, AC-21 · after cancelling, the focus goes to the title', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'cancel').mockResolvedValue({ appointment: { ...ONE, status: 'cancelled' }, changed: 1 })
    const { user } = await openAppointment(ONE)
    await click(user, 'Cancelar atendimento')

    // Act
    await click(user, 'Cancelar somente este')

    // Assert
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Maria Oliveira' })).toHaveFocus())
  })
})
