import { AUTH_MESSAGES, SCHEDULE_SETTINGS_MESSAGES } from '@favo/shared'
import type { ScheduleSettings } from '@favo/shared'
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appointmentsApi, patientsApi } from '@/lib/api'
import { scheduleSettingsApi } from '@/lib/schedule-api'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { WithDrawers } from '@/test/WithDrawers'
import { findToast } from '@/test/toast'
import { NO_SETTINGS, SETTINGS } from './block-fixtures'
import { appointment, PATIENTS } from './fixtures'
import { ScheduleRoutes } from './ScheduleRoutes'
import { OFFLINE } from './test-support'

async function openSettings(settings: ScheduleSettings = SETTINGS) {
  vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue(settings)
  const view = renderAt('/schedule/settings', '/*', <ScheduleRoutes />)
  await screen.findByRole('heading', { name: 'Horários de atendimento' })
  return view
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

const thursday = () => within(screen.getByRole('group', { name: 'Quinta' }))

// SPEC-030 · Set the working hours and block the schedule; SPEC-031 · Remind the patients by e-mail
describe('ScheduleSettingsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('SPEC-030, AC-1 · shows the seven days, with the hours or "Não atende"', async () => {
    // Act
    await openSettings()

    // Assert
    expect(screen.getAllByText('Não atende')).toHaveLength(5)
    expect(thursday().getByRole('checkbox')).toBeChecked()
    expect(screen.getByLabelText('Quinta, início')).toHaveValue('08:00')
    expect(screen.getByLabelText('Quinta, fim')).toHaveValue('12:00')
    expect(screen.getByText('Fora deles a agenda avisa, mas deixa marcar.')).toBeInTheDocument()
  })

  it('SPEC-030, AC-1 · saves the days', async () => {
    // Arrange
    const save = vi.spyOn(scheduleSettingsApi, 'save').mockResolvedValue(SETTINGS)
    const { user } = await openSettings()
    await user.click(screen.getByRole('checkbox', { name: 'Terça' }))
    await user.click(screen.getByRole('checkbox', { name: 'Segunda' }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(await findToast(SCHEDULE_SETTINGS_MESSAGES.saved)).toBeInTheDocument()
    expect(save).toHaveBeenCalledWith({
      workingHours: [
        { weekday: 2, start: '08:00', end: '18:00' },
        { weekday: 4, start: '08:00', end: '12:00' },
      ],
      reminders: SETTINGS.reminders,
    })
  })

  it.each([
    ['an end before the start', '07:00'],
    ['no end', ''],
  ])('SPEC-030, AC-2 · %s is not saved', async (_, end) => {
    // Arrange
    const save = vi.spyOn(scheduleSettingsApi, 'save')
    const { user } = await openSettings()
    fill('Quinta, fim', end)

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(thursday().getByText(SCHEDULE_SETTINGS_MESSAGES.end)).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
  })

  it('SPEC-030, AC-22 · a failure to load shows no hours, and offers to try again', async () => {
    // Arrange
    vi.spyOn(scheduleSettingsApi, 'get').mockRejectedValue(OFFLINE)

    // Act
    renderAt('/schedule/settings', '/*', <ScheduleRoutes />)

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.queryByText('Não atende')).not.toBeInTheDocument()
  })

  it('SPEC-031, AC-1 · shows what the patient reads and who receives', async () => {
    // Act
    await openSettings()

    // Assert
    expect(screen.getByLabelText('Enviar lembrete por e-mail')).not.toBeChecked()
    expect(screen.getByLabelText('Quando enviar')).toHaveTextContent('1 dia antes')
    expect(screen.getByLabelText('Resposta')).toHaveTextContent('Pedir confirmação')
    expect(screen.getByText('Olá, Beatriz. Você tem um horário com Helena Prado em 31/12, às 09:00.')).toBeInTheDocument()
    expect(screen.getByText('O e-mail não cita psicologia nem o tipo de atendimento.')).toBeInTheDocument()
    expect(screen.getByText('Pacientes que aceitaram receber. No caso de menor de idade, o responsável.')).toBeInTheDocument()
  })

  it('SPEC-031, AC-1 · says where the acceptance of each patient is recorded', async () => {
    // Act
    await openSettings()

    // Assert
    expect(screen.getByText('Marque "Aceita receber lembretes por e-mail" no cadastro de cada paciente que aceitou.')).toBeInTheDocument()
  })

  it('SPEC-031, AC-22 · with the reminders off in this environment, says so and offers nothing to turn on', async () => {
    // Act
    await openSettings({ ...SETTINGS, remindersAvailable: false })

    // Assert
    expect(screen.getByText(SCHEDULE_SETTINGS_MESSAGES.remindersUnavailable)).toBeInTheDocument()
    expect(screen.queryByLabelText('Enviar lembrete por e-mail')).not.toBeInTheDocument()
  })

  it('SPEC-030, AC-1 · unmarking a day and marking it again keeps its hours', async () => {
    // Arrange
    const { user } = await openSettings()
    await user.click(thursday().getByRole('checkbox'))

    // Act
    await user.click(thursday().getByRole('checkbox'))

    // Assert
    expect(screen.getByLabelText('Quinta, fim')).toHaveValue('12:00')
  })

  it('SPEC-031, AC-1 · saves the reminders', async () => {
    // Arrange
    const save = vi.spyOn(scheduleSettingsApi, 'save').mockResolvedValue(SETTINGS)
    const { user } = await openSettings()
    await user.click(screen.getByLabelText('Enviar lembrete por e-mail'))
    await choose(user, 'Quando enviar', '2 dias antes')
    await choose(user, 'Resposta', 'Só lembrar')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    await findToast(SCHEDULE_SETTINGS_MESSAGES.saved)
    expect(save).toHaveBeenCalledWith({ workingHours: SETTINGS.workingHours, reminders: { enabled: true, daysBefore: 2, asksAnswer: false } })
  })

  it('SPEC-030, AC-1 · a failure to save keeps what was changed', async () => {
    // Arrange
    vi.spyOn(scheduleSettingsApi, 'save').mockRejectedValue(OFFLINE)
    const { user } = await openSettings()
    fill('Quinta, fim', '13:00')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByLabelText('Quinta, fim')).toHaveValue('13:00')
  })
})

describe('outside of the working hours', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue(SETTINGS)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const openForm = async (date: string, time: string) => {
    const { user } = renderAt(`/schedule/new?date=${date}`, '*', <WithDrawers>{null}</WithDrawers>)
    await screen.findByRole('heading', { name: 'Agendar atendimento' })
    fill('Horário', time)
    return user
  }

  it.each([
    ['a session that ends after the hours', '2026-12-31', '11:30', 'Fora do seu horário de atendimento. Quinta: das 08:00 às 12:00.'],
    ['a day without hours', '2026-12-30', '09:00', 'Fora do seu horário de atendimento. Quarta: não atende.'],
  ])('SPEC-030, AC-3 · %s', async (_, date, time, message) => {
    // Act
    await openForm(date, time)

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agendar' })).toBeEnabled()
  })

  it('SPEC-030, AC-3 · rescheduling says it too', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({
      ...appointment('2026-12-31T12:00:00.000Z', { id: 'a1' }),
      notes: null,
      revision: 1,
      progressNoteId: null,
      receiptIssued: false, followingReceiptsIssued: 0,
    })
    const { user } = renderAt('/schedule/a1', '/*', <ScheduleRoutes />)
    await user.click(await screen.findByRole('button', { name: 'Remarcar' }))

    // Act
    fill('Horário', '15:00')

    // Assert
    expect(await screen.findByText(/^Fora do seu horário de atendimento\./)).toBeInTheDocument()
  })

  it('SPEC-030, AC-4 · a series says how many sessions are outside', async () => {
    // Arrange
    vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue({ ...SETTINGS, workingHours: [{ weekday: 1, start: '08:00', end: '18:00' }] })
    const user = await openForm('2026-12-31', '09:00')

    // Act
    await user.click(screen.getByLabelText('Repetir'))

    // Assert
    expect(await screen.findByText(SCHEDULE_SETTINGS_MESSAGES.outsideSeries(4))).toBeInTheDocument()
  })

  it.each([
    ['AC-3 · inside of the hours', SETTINGS],
    ['AC-5 · without any day set', NO_SETTINGS],
  ])('SPEC-030, %s, nothing is said', async (_, settings) => {
    // Arrange
    const get = vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue(settings)

    // Act
    await openForm('2026-12-31', '09:00')

    // Assert
    await vi.waitFor(() => expect(get).toHaveBeenCalled())
    expect(screen.queryByText(/horário de atendimento/)).not.toBeInTheDocument()
  })
})
