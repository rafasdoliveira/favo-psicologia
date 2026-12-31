import { APPOINTMENT_MESSAGES, AUTH_MESSAGES, PAYMENT_MESSAGES } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import type { InitialEntry } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi, patientsApi } from '@/lib/api'
import { remindersApi, scheduleBlocksApi, scheduleSettingsApi } from '@/lib/schedule-api'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { WithDrawers } from '@/test/WithDrawers'
import { NO_SETTINGS } from './block-fixtures'
import { appointment, MARIA_ID, PATIENTS, PEDRO_ID } from './fixtures'
import { ScheduleRoutes } from './ScheduleRoutes'
import { choose } from '@/test/choose'

/** The form with the schedule it leads to, to see what the schedule shows after saving. */
function renderWithSchedule(entry: InitialEntry = '/schedule/new') {
  return renderAt(entry, '*', <WithDrawers><ScheduleRoutes /></WithDrawers>)
}

const series = (count: number) =>
  Array.from({ length: count }, (_, i) => appointment(new Date(Date.UTC(2026, 11, 16 + 7 * i, 17)).toISOString()))

function renderForm(entry: InitialEntry = '/schedule/new') {
  return renderAt(entry, '*', <WithDrawers>{null}</WithDrawers>)
}

type User = ReturnType<typeof renderForm>['user']

async function fillOne(user: User) {
  await choose(user, 'Paciente', 'Maria Oliveira')
  const date = screen.getByLabelText('Data')
  await user.clear(date)
  await user.type(date, '16/12/2026')
  await user.type(screen.getByLabelText('Horário'), '14:00')
}

async function repeatWeekly(user: User, sessions: string) {
  await user.click(screen.getByLabelText('Repetir'))
  await choose(user, 'Repetir a cada', 'Semanalmente')
  const count = screen.getByLabelText('Número de sessões')
  await user.clear(count)
  await user.type(count, sessions)
}

function save(user: User) {
  return user.click(screen.getByRole('button', { name: 'Agendar' }))
}

function overlap(conflicts: { start: string; other: string }[]) {
  return new ApiRequestError(409, APPOINTMENT_MESSAGES.overlap, {
    message: APPOINTMENT_MESSAGES.overlap,
    conflicts: conflicts.map(({ start, other }) => ({
      start,
      appointment: { id: 'x', start: other, end: new Date(new Date(other).getTime() + 50 * 60_000).toISOString(), patientName: 'Maria Oliveira' },
    })),
  })
}

describe('NewAppointmentDrawer', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [] })
    vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue(NO_SETTINGS)
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('AC-1 · schedules with 50 minutes and "Atendimento", then opens the schedule at its date', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
    const { user } = renderForm()
    await fillOne(user)

    // Act
    await save(user)

    // Assert
    expect(create).toHaveBeenCalledWith({
      patientId: MARIA_ID,
      date: '2026-12-16',
      time: '14:00',
      durationMinutes: 50,
      type: 'session',
      notes: null,
      fee: null,
      repeat: null,
      allowOverlap: false,
    })
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/schedule?date=2026-12-16'))
  })

  it('AC-2 · shows how many appointments the series creates before saving', async () => {
    // Arrange
    const { user } = renderForm()
    await fillOne(user)

    // Act
    await repeatWeekly(user, '10')

    // Assert
    expect(screen.getByText(APPOINTMENT_MESSAGES.seriesPreview(10, '2026-12-16', '2027-02-17'))).toBeInTheDocument()
  })

  it('AC-1 · the schedule opens at its date with the message and the appointment', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
    const { user } = renderWithSchedule()
    await fillOne(user)

    // Act
    await save(user)

    // Assert
    expect(await findToast('Atendimento agendado.')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /14:00 às 14:50, Maria Oliveira/ })).toBeInTheDocument()
  })

  it('AC-2 · the count follows a change of the end', async () => {
    // Arrange
    const { user } = renderForm()
    await fillOne(user)
    await repeatWeekly(user, '10')
    await user.click(screen.getByLabelText('Em uma data'))

    // Act
    await user.type(screen.getByLabelText('Data final'), '13/01/2027')

    // Assert
    expect(screen.getByText(APPOINTMENT_MESSAGES.seriesPreview(5, '2026-12-16', '2027-01-13'))).toBeInTheDocument()
  })

  it('AC-2 · the count follows a change of the frequency', async () => {
    // Arrange
    const { user } = renderForm()
    await fillOne(user)
    await repeatWeekly(user, '10')

    // Act
    await choose(user, 'Repetir a cada', 'A cada 2 semanas')

    // Assert
    expect(screen.getByText(APPOINTMENT_MESSAGES.seriesPreview(10, '2026-12-16', '2027-04-21'))).toBeInTheDocument()
  })

  it('AC-2 · the count follows a change of the first date', async () => {
    // Arrange
    const { user } = renderForm()
    await fillOne(user)
    await repeatWeekly(user, '10')
    const date = screen.getByLabelText('Data')
    await user.clear(date)

    // Act
    await user.type(date, '17/12/2026')

    // Assert
    expect(screen.getByText(APPOINTMENT_MESSAGES.seriesPreview(10, '2026-12-17', '2027-02-18'))).toBeInTheDocument()
  })

  it('AC-6 · shows no count for a series ending more than one year after the first session', async () => {
    // Arrange
    const { user } = renderForm()
    await fillOne(user)

    // Act
    await repeatWeekly(user, '54')

    // Assert
    expect(screen.queryByText(/Serão criados/)).not.toBeInTheDocument()
  })

  it('AC-3 · the schedule shows how many appointments were scheduled', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: series(10) })
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderWithSchedule()
    await fillOne(user)
    await repeatWeekly(user, '10')

    // Act
    await save(user)

    // Assert
    expect(await findToast('10 atendimentos agendados.')).toBeInTheDocument()
  })

  it('AC-3 · sends the series of 10 weekly sessions', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: series(10) })
    const { user } = renderForm()
    await fillOne(user)
    await repeatWeekly(user, '10')

    // Act
    await save(user)

    // Assert
    expect(create.mock.calls[0][0].repeat).toEqual({ frequency: 'weekly', count: 10, until: null })
  })

  it('AC-7 · shows the clash with the two choices and keeps the form', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockRejectedValue(
      overlap([{ start: '2026-12-16T17:00:00.000Z', other: '2026-12-16T17:00:00.000Z' }]),
    )
    const { user } = renderForm()
    await fillOne(user)

    // Act
    await save(user)

    // Assert
    const warning = await screen.findByRole('alertdialog', { name: 'Horário ocupado' })
    expect(warning).toHaveTextContent('Este horário coincide com: 16/12/2026 14:00–14:50 · Maria Oliveira.')
    expect(within(warning).getByRole('button', { name: 'Agendar mesmo assim' })).toBeInTheDocument()
    expect(within(warning).getByRole('button', { name: 'Escolher outro horário' })).toBeInTheDocument()
  })

  it('AC-8 · "Agendar mesmo assim" sends again with allowOverlap', async () => {
    // Arrange
    const create = vi
      .spyOn(appointmentsApi, 'create')
      .mockRejectedValueOnce(overlap([{ start: '2026-12-16T17:00:00.000Z', other: '2026-12-16T17:00:00.000Z' }]))
      .mockResolvedValueOnce({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
    const { user } = renderForm()
    await fillOne(user)
    await save(user)

    // Act
    await user.click(await screen.findByRole('button', { name: 'Agendar mesmo assim' }))

    // Assert
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ allowOverlap: true }))
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/schedule?date=2026-12-16'))
  })

  it('AC-8 · after "Agendar mesmo assim" the schedule shows both appointments', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create')
      .mockRejectedValueOnce(overlap([{ start: '2026-12-16T17:00:00.000Z', other: '2026-12-16T17:00:00.000Z' }]))
      .mockResolvedValueOnce({ appointments: [appointment('2026-12-16T17:00:00.000Z', { id: 'new' })] })
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({
      appointments: [appointment('2026-12-16T17:00:00.000Z'), appointment('2026-12-16T17:00:00.000Z', { id: 'new', patientName: 'Pedro Reis' })],
    })
    const { user } = renderWithSchedule()
    await fillOne(user)
    await save(user)

    // Act
    await user.click(await screen.findByRole('button', { name: 'Agendar mesmo assim' }))

    // Assert
    expect(await screen.findByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Pedro Reis/ })).toBeInTheDocument()
  })

  it('SPEC-023, AC-14 · Esc closes only the warning, and the form stays as it was', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockRejectedValue(
      overlap([{ start: '2026-12-16T17:00:00.000Z', other: '2026-12-16T17:00:00.000Z' }]),
    )
    const { user } = renderForm()
    await fillOne(user)
    await save(user)
    await screen.findByRole('alertdialog')

    // Act
    await user.keyboard('{Escape}')

    // Assert
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(within(screen.getByRole('dialog', { name: 'Agendar atendimento' })).getByLabelText('Horário')).toHaveValue('14:00')
  })

  it('AC-8 · after a change, saving checks the new time for clashes again', async () => {
    // Arrange
    const create = vi
      .spyOn(appointmentsApi, 'create')
      .mockRejectedValueOnce(overlap([{ start: '2026-12-16T17:00:00.000Z', other: '2026-12-16T17:00:00.000Z' }]))
      .mockResolvedValueOnce({ appointments: [appointment('2026-12-16T19:00:00.000Z')] })
    const { user } = renderForm()
    await fillOne(user)
    await save(user)
    await user.click(await screen.findByRole('button', { name: 'Escolher outro horário' }))
    const time = screen.getByLabelText('Horário')
    await user.clear(time)
    await user.type(time, '16:00')

    // Act
    await save(user)

    // Assert
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ time: '16:00', allowOverlap: false }))
  })

  it('AC-9 · "Escolher outro horário" closes the warning, sends nothing and keeps what was typed', async () => {
    // Arrange
    const create = vi
      .spyOn(appointmentsApi, 'create')
      .mockRejectedValue(overlap([{ start: '2026-12-16T17:00:00.000Z', other: '2026-12-16T17:00:00.000Z' }]))
    const { user } = renderForm()
    await fillOne(user)
    await save(user)

    // Act
    await user.click(await screen.findByRole('button', { name: 'Escolher outro horário' }))

    // Assert
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(create).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Horário')).toHaveValue('14:00')
    await waitFor(() => expect(screen.getByLabelText('Horário')).toHaveFocus())
  })

  it('AC-10 · lists each clashing session of a series', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockRejectedValue(
      overlap([
        { start: '2026-12-23T17:00:00.000Z', other: '2026-12-23T17:00:00.000Z' },
        { start: '2027-01-06T17:00:00.000Z', other: '2027-01-06T17:20:00.000Z' },
      ]),
    )
    const { user } = renderForm()
    await fillOne(user)
    await repeatWeekly(user, '10')

    // Act
    await save(user)

    // Assert
    const items = within(await screen.findByRole('alertdialog')).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'A sessão de 23/12/2026 14:00 coincide com: 23/12/2026 14:00–14:50 · Maria Oliveira.',
      'A sessão de 06/01/2027 14:00 coincide com: 06/01/2027 14:20–15:10 · Maria Oliveira.',
    ])
  })

  it('AC-15 · fills in the date of the schedule it came from', async () => {
    // Act
    renderForm('/schedule/new?date=2026-12-18')

    // Assert
    expect(await screen.findByLabelText('Data')).toHaveValue('18/12/2026')
  })

  it('AC-18 · shows the message under each invalid field, keeps what was typed and sends nothing', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create')
    const { user } = renderForm()
    const duration = screen.getByLabelText('Duração (minutos)')
    await user.clear(duration)
    await user.type(duration, '5')

    // Act
    await save(user)

    // Assert
    expect(screen.getByLabelText('Paciente')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.patient)
    expect(screen.getByLabelText('Horário')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.time)
    expect(screen.getByLabelText('Duração (minutos)')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.duration)
    expect(screen.getByLabelText('Duração (minutos)')).toHaveValue(5)
    expect(screen.getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(create).not.toHaveBeenCalled()
  })

  it('AC-18 · shows the date message for a date that is not real', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create')
    const { user } = renderForm()
    await fillOne(user)
    await user.clear(screen.getByLabelText('Data'))

    // Act
    await save(user)

    // Assert
    expect(screen.getByLabelText('Data')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.date)
    expect(create).not.toHaveBeenCalled()
  })

  it('AC-18 · shows the notes message for notes over 2,000 characters', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create')
    const { user } = renderForm()
    await fillOne(user)
    await user.click(screen.getByLabelText('Observações'))
    await user.paste('a'.repeat(2001))

    // Act
    await save(user)

    // Assert
    expect(screen.getByLabelText('Observações')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.notes)
    expect(create).not.toHaveBeenCalled()
  })

  it('AC-23 · says when the patients to choose from could not be loaded', async () => {
    // Arrange
    vi.mocked(patientsApi.list).mockRejectedValue(new ApiRequestError(500, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected }))

    // Act
    renderForm()

    // Assert
    expect(await screen.findByLabelText('Paciente')).toHaveAccessibleDescription(AUTH_MESSAGES.unexpected)
  })

  it('AC-18 · shows under the field the message of the series', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create')
    const { user } = renderForm()
    await fillOne(user)
    await repeatWeekly(user, '105')

    // Act
    await save(user)

    // Assert
    expect(screen.getByLabelText('Número de sessões')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.count)
    expect(create).not.toHaveBeenCalled()
  })

  it('AC-19 · offers only the active patients', async () => {
    // Arrange
    const { user } = renderForm()

    // Act
    await user.click(await screen.findByLabelText('Paciente'))

    // Assert
    expect(await screen.findByRole('option', { name: 'Maria Oliveira' })).toBeInTheDocument()
    expect(patientsApi.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'active' }))
  })

  it('AC-19 · shows under the patient the refusal of the API', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockRejectedValue(
      new ApiRequestError(400, AUTH_MESSAGES.invalidData, {
        message: AUTH_MESSAGES.invalidData,
        fields: { patientId: APPOINTMENT_MESSAGES.patient },
      }),
    )
    const { user } = renderForm()
    await fillOne(user)

    // Act
    await save(user)

    // Assert
    expect(await screen.findByLabelText('Paciente')).toHaveAccessibleDescription(APPOINTMENT_MESSAGES.patient)
  })

  it.each([
    ['the API fails', new ApiRequestError(500, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })],
    ['the network fails', new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })],
  ])('AC-23 · when %s, says something went wrong and keeps what was typed', async (_case, failure) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'create').mockRejectedValue(failure)
    const { user } = renderForm()
    await fillOne(user)

    // Act
    await save(user)

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(screen.getByLabelText('Horário')).toHaveValue('14:00')
  })

  it('SPEC-007 AC-1 · sends the fee typed in reais', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
    const { user } = renderForm()
    await fillOne(user)
    await user.type(screen.getByLabelText('Valor (R$)'), '1.180,5')

    // Act
    await save(user)

    // Assert
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ fee: '1180.50' }))
  })

  it('SPEC-007 AC-16 · shows the message under an invalid fee, keeps it and sends nothing', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create')
    const { user } = renderForm()
    await fillOne(user)
    await user.type(screen.getByLabelText('Valor (R$)'), '180,505')

    // Act
    await save(user)

    // Assert
    expect(screen.getByLabelText('Valor (R$)')).toHaveAccessibleDescription(PAYMENT_MESSAGES.fee)
    expect(screen.getByLabelText('Valor (R$)')).toHaveValue('180,505')
    expect(create).not.toHaveBeenCalled()
  })

  describe('SPEC-023 · over the page it was opened from', () => {
    const from = (pathname: string, search = '') => ({ pathname: '/schedule/new', state: { behind: { pathname, search, hash: '', state: null, key: 'k' } } })

    it('AC-12 · what the address brings is filled in and does not count as typed', async () => {
      // Arrange
      const { user } = renderWithSchedule(`/schedule/new?date=2026-12-18&time=11:00&patientId=${MARIA_ID}`)
      await waitFor(() => expect(screen.getByLabelText('Paciente')).toHaveTextContent('Maria Oliveira'))
      const filled = [screen.getByLabelText('Data'), screen.getByLabelText('Horário')].map((field) => (field as HTMLInputElement).value)

      // Act
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))

      // Assert
      expect(filled).toEqual(['18/12/2026', '11:00'])
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(screen.getByTestId('path')).toHaveTextContent(/^\/schedule$/)
    })

    it('AC-12 · what is not valid in the address is left out', async () => {
      // Act
      renderWithSchedule('/schedule/new?date=2026-02-30&time=25:00&patientId=outro')

      // Assert
      expect(await screen.findByLabelText('Data')).toHaveValue('14/12/2026')
      expect(screen.getByLabelText('Horário')).toHaveValue('')
      expect(screen.getByLabelText('Paciente')).toHaveTextContent('Escolha o paciente')
    })

    it.each([
      ['in the day she was using, at the new date', '/schedule', '?view=day&date=2026-12-14', '/schedule?view=day&date=2026-12-16'],
      ['without the filter of another patient', '/schedule', `?patientId=${PEDRO_ID}`, '/schedule?date=2026-12-16'],
      ['with the filter of the same patient', '/schedule', `?patientId=${MARIA_ID}`, `/schedule?patientId=${MARIA_ID}&date=2026-12-16`],
      ['in the week, coming from the start page', '/home', '', '/schedule?date=2026-12-16'],
    ])('AC-13 · saved, the schedule opens %s', async (_, pathname, search, path) => {
      // Arrange
      vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
      const { user } = renderForm(from(pathname, search))
      await fillOne(user)

      // Act
      await save(user)

      // Assert
      await waitFor(() => expect(screen.getByTestId('path').textContent).toBe(path))
    })
  })
})
