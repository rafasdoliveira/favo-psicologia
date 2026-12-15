import { APPOINTMENT_MESSAGES, AUTH_MESSAGES } from '@favo/shared'
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi, patientsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { appointment, MARIA_ID, PATIENTS } from './fixtures'
import { AppointmentFormPage } from './AppointmentFormPage'

function renderForm(entry = '/schedule/new') {
  return renderAt(entry, '/schedule/new', <AppointmentFormPage />)
}

type User = ReturnType<typeof renderForm>['user']

async function fillOne(user: User) {
  await user.selectOptions(await screen.findByLabelText('Paciente'), 'Maria Oliveira')
  const date = screen.getByLabelText('Data')
  await user.clear(date)
  await user.type(date, '2026-12-16')
  await user.type(screen.getByLabelText('Horário'), '14:00')
}

async function repeatWeekly(user: User, sessions: string) {
  await user.click(screen.getByLabelText('Repetir'))
  await user.selectOptions(screen.getByLabelText('Repetir a cada'), 'Semanalmente')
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

describe('AppointmentFormPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('AC-1 · schedules with 50 minutes and "Atendimento", then opens the day in the schedule', async () => {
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
      repeat: null,
      allowOverlap: false,
    })
    expect(await screen.findByTestId('path')).toHaveTextContent('/schedule?view=day&date=2026-12-16')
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

  it('AC-2 · the count follows a change of the end', async () => {
    // Arrange
    const { user } = renderForm()
    await fillOne(user)
    await repeatWeekly(user, '10')

    // Act
    await user.click(screen.getByLabelText('Em'))
    await user.type(screen.getByLabelText('Data final'), '2027-01-13')

    // Assert
    expect(screen.getByText(APPOINTMENT_MESSAGES.seriesPreview(5, '2026-12-16', '2027-01-13'))).toBeInTheDocument()
  })

  it('AC-3 · sends the series of 10 weekly sessions', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create').mockResolvedValue({ appointments: [] })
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
    const warning = await screen.findByRole('alertdialog')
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
    expect(await screen.findByTestId('path')).toHaveTextContent('/schedule?view=day&date=2026-12-16')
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
    expect(await screen.findByLabelText('Data')).toHaveValue('2026-12-18')
  })

  it('AC-18 · shows the message under each invalid field, keeps what was typed and sends nothing', async () => {
    // Arrange
    const create = vi.spyOn(appointmentsApi, 'create')
    const { user } = renderForm()
    await screen.findByRole('option', { name: 'Maria Oliveira' })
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
    // Act
    renderForm()

    // Assert
    await screen.findByRole('option', { name: 'Maria Oliveira' })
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
})
