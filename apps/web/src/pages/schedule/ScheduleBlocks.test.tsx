import { APPOINTMENT_MESSAGES, AUTH_MESSAGES, BLOCK_MESSAGES } from '@favo/shared'
import type { BlockedSession } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi, patientsApi } from '@/lib/api'
import { remindersApi, scheduleBlocksApi, scheduleSettingsApi } from '@/lib/schedule-api'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { LUNCH, NO_SETTINGS, VACATION } from './block-fixtures'
import { appointment, MARIA_ID, PATIENTS } from './fixtures'
import { ScheduleRoutes } from './ScheduleRoutes'
import { OFFLINE } from './test-support'

const WEEK = '/schedule?date=2026-12-30'
const SESSIONS: BlockedSession[] = [
  { id: 'a1', patientName: 'Beatriz Sampaio', start: '2026-12-31T12:00:00.000Z' },
  { id: 'a2', patientName: 'Theo Albuquerque', start: '2026-12-31T13:00:00.000Z' },
]
/** What the window sends when only the days are changed. */
const SENT = { reason: 'vacation', from: '2026-12-31', to: '2027-01-08', startTime: null, endTime: null, weekly: false }

function open(path = WEEK) {
  return renderAt(path, '/*', <ScheduleRoutes />)
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

async function openBlock() {
  const { user } = open()
  await user.click(await screen.findByRole('button', { name: 'Bloquear horário' }))
  await screen.findByRole('dialog', { name: 'Bloquear horário' })
  fill('De', '31/12/2026')
  fill('Até', '08/01/2027')
  return user
}

/** The window asking what to do with the two sessions. */
async function openQuestion() {
  vi.spyOn(scheduleBlocksApi, 'preview').mockResolvedValue({ sessions: SESSIONS })
  const user = await openBlock()
  await user.click(await screen.findByRole('button', { name: 'Continuar' }))
  await screen.findByRole('dialog', { name: 'O que fazer com os 2 atendimentos?' })
  return user
}

const day = (name: RegExp) => within(screen.getByRole('region', { name }))

// SPEC-030 · Set the working hours and block the schedule
describe('blocks of the schedule', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [] })
    vi.spyOn(scheduleBlocksApi, 'preview').mockResolvedValue({ sessions: [] })
    vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue(NO_SETTINGS)
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [] })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('AC-6 · asks the reason and the period, and the hours only without the whole day', async () => {
    // Arrange
    const user = await openBlock()
    const before = screen.queryByLabelText('Início')

    // Act
    await user.click(screen.getByLabelText('Dia inteiro'))

    // Assert
    expect(before).not.toBeInTheDocument()
    expect(screen.getByLabelText('Início')).toBeInTheDocument()
    expect(screen.getByLabelText('Fim')).toBeInTheDocument()
    expect(screen.getByLabelText('Motivo')).toHaveTextContent('Férias')
    expect(screen.getByText('Só você vê o motivo.')).toBeInTheDocument()
    expect(screen.getByLabelText('Repetir toda semana')).not.toBeChecked()
  })

  it('AC-7 · without sessions in the period, blocks at once', async () => {
    // Arrange
    const create = vi.spyOn(scheduleBlocksApi, 'create').mockResolvedValue({ block: { ...VACATION, reason: 'holiday' }, sessions: 0 })
    const user = await openBlock()
    await choose(user, 'Motivo', 'Feriado')

    // Act
    await user.click(await screen.findByRole('button', { name: 'Bloquear' }))

    // Assert
    expect(await findToast('Horário bloqueado.')).toBeInTheDocument()
    expect(create).toHaveBeenCalledWith({ ...SENT, reason: 'holiday', sessions: null })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('AC-7 · lists the sessions of the period', async () => {
    // Arrange
    vi.spyOn(scheduleBlocksApi, 'preview').mockResolvedValue({ sessions: SESSIONS })

    // Act
    await openBlock()

    // Assert
    expect(await screen.findByText('2 atendimentos no período')).toBeInTheDocument()
    expect(screen.getByText('Beatriz Sampaio, 31/12 às 09:00.')).toBeInTheDocument()
    expect(screen.getByText('Theo Albuquerque, 31/12 às 10:00.')).toBeInTheDocument()
  })

  it.each([
    ['AC-8', 'Cancelar e avisar', 'cancel', 'Férias bloqueadas. 2 atendimentos cancelados.'],
    ['AC-9', 'Manter os 2', 'keep', 'Férias bloqueadas. 2 atendimentos mantidos.'],
  ])('%s · "%s" blocks and says what was done with the sessions', async (_, button, action, message) => {
    // Arrange
    const create = vi.spyOn(scheduleBlocksApi, 'create').mockResolvedValue({ block: VACATION, sessions: 2 })
    const user = await openQuestion()

    // Act
    await user.click(screen.getByRole('button', { name: button }))

    // Assert
    expect(await findToast(message)).toBeInTheDocument()
    expect(create).toHaveBeenCalledWith({ ...SENT, sessions: { action, ids: ['a1', 'a2'] } })
  })

  it('AC-7 · the question says who is in the period and that they are told', async () => {
    // Act
    await openQuestion()

    // Assert
    expect(
      screen.getByText('Beatriz Sampaio e Theo Albuquerque têm horário em 31/12. Quem tem e-mail recebe o aviso do cancelamento.'),
    ).toBeInTheDocument()
  })

  it('AC-7 · "Voltar" goes back to the period, as it was filled in', async () => {
    // Arrange
    const user = await openQuestion()

    // Act
    await user.click(screen.getByRole('button', { name: 'Voltar' }))

    // Assert
    expect(screen.getByLabelText('Até')).toHaveValue('08/01/2027')
  })

  it('AC-10 · when the sessions changed meanwhile, shows the current ones', async () => {
    // Arrange
    const message = BLOCK_MESSAGES.sessionsChanged
    vi.spyOn(scheduleBlocksApi, 'create').mockRejectedValue(new ApiRequestError(409, message, { message, sessions: SESSIONS }))
    const user = await openQuestion()
    vi.spyOn(scheduleBlocksApi, 'preview').mockResolvedValue({ sessions: SESSIONS.slice(0, 1) })

    // Act
    await user.click(screen.getByRole('button', { name: 'Manter os 2' }))

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(await screen.findByText('1 atendimento no período')).toBeInTheDocument()
  })

  it.each([
    ['the end before the start', '30/12/2026', BLOCK_MESSAGES.toBeforeFrom],
    ['over a year', '08/01/2028', BLOCK_MESSAGES.tooLong],
  ])('AC-11 · %s is not sent', async (_, to, message) => {
    // Arrange
    const create = vi.spyOn(scheduleBlocksApi, 'create')
    const user = await openBlock()
    fill('Até', to)

    // Act
    await user.click(screen.getByRole('button', { name: 'Bloquear' }))

    // Assert
    expect(screen.getByLabelText('Até')).toHaveAccessibleDescription(message)
    expect(create).not.toHaveBeenCalled()
  })

  it('AC-11 · hours that end before they start are not sent', async () => {
    // Arrange
    const user = await openBlock()
    await user.click(screen.getByLabelText('Dia inteiro'))
    fill('Início', '13:00')
    fill('Fim', '12:00')

    // Act
    await user.click(screen.getByRole('button', { name: 'Bloquear' }))

    // Assert
    expect(screen.getByLabelText('Fim')).toHaveAccessibleDescription(BLOCK_MESSAGES.end)
  })

  it('AC-13, AC-17 · each blocked day shows the reason and the period or the hours, whatever the patient', async () => {
    // Arrange
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [VACATION, LUNCH] })

    // Act
    open(`${WEEK}&patientId=${MARIA_ID}`)

    // Assert
    expect(await screen.findAllByRole('button', { name: /Férias De 31\/12\/2026 a 08\/01\/2027/ })).toHaveLength(4)
    expect(day(/terça-feira, 29\/12/).getByRole('button', { name: /Compromisso pessoal 12:00–13:00/ })).toBeInTheDocument()
    expect(day(/quarta-feira, 30\/12/).queryByRole('button')).not.toBeInTheDocument()
    expect(scheduleBlocksApi.list).toHaveBeenCalledWith({ from: '2026-12-28', to: '2027-01-03' })
  })

  it('AC-18 · unblocks', async () => {
    // Arrange
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValueOnce({ blocks: [LUNCH] }).mockResolvedValue({ blocks: [] })
    const remove = vi.spyOn(scheduleBlocksApi, 'remove').mockResolvedValue({})
    const { user } = open()
    await user.click(await screen.findByRole('button', { name: /Compromisso pessoal/ }))
    // It leaves every week, not only this one
    await screen.findByText(/Toda semana desde 29\/12\/2026/)

    // Act
    await user.click(screen.getByRole('button', { name: 'Desbloquear' }))

    // Assert
    expect(await findToast(BLOCK_MESSAGES.removed)).toBeInTheDocument()
    expect(remove).toHaveBeenCalledWith('b2')
    expect(screen.queryByRole('button', { name: /Compromisso pessoal/ })).not.toBeInTheDocument()
    // The block that had the focus is gone
    expect(screen.getByRole('heading', { name: /terça-feira, 29\/12/ })).toHaveFocus()
  })

  it('AC-22 · without the blocks, no day is shown as free, and trying again shows them', async () => {
    // Arrange
    vi.spyOn(scheduleBlocksApi, 'list').mockRejectedValueOnce(OFFLINE).mockResolvedValue({ blocks: [LUNCH] })
    const { user } = open()
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    const free = screen.queryByRole('region', { name: /quinta-feira, 31\/12/ })

    // Act
    await user.click(retry)

    // Assert
    expect(free).not.toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /Compromisso pessoal/ })).toBeInTheDocument()
  })

  it('AC-22 · without the sessions of the period, it does not block', async () => {
    // Arrange
    vi.spyOn(scheduleBlocksApi, 'preview').mockRejectedValue(OFFLINE)

    // Act
    await openBlock()

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Bloquear' })).toBeDisabled()
  })

  describe('scheduling', () => {
    const blockedOn = (days: string[]) => {
      const message = APPOINTMENT_MESSAGES.blocked(days)
      return new ApiRequestError(409, message, { message, blocked: days })
    }

    async function schedule(repeat: boolean) {
      const { user } = open('/schedule/new?date=2026-12-31')
      await choose(user, 'Paciente', 'Maria Oliveira')
      fill('Horário', '09:00')
      if (repeat) await user.click(screen.getByLabelText('Repetir'))
      await user.click(screen.getByRole('button', { name: 'Agendar' }))
      return user
    }

    it('AC-14 · says that the day is blocked, without a way to schedule anyway', async () => {
      // Arrange
      vi.spyOn(appointmentsApi, 'create').mockRejectedValue(blockedOn(['2026-12-31']))

      // Act
      await schedule(false)

      // Assert
      expect(await screen.findByText('A agenda está bloqueada em 31/12/2026.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Agendar sem estas datas' })).not.toBeInTheDocument()
    })

    it('AC-15 · a series offers to leave the blocked days out', async () => {
      // Arrange
      const create = vi
        .spyOn(appointmentsApi, 'create')
        .mockRejectedValueOnce(blockedOn(['2026-12-31', '2027-01-07']))
        .mockResolvedValue({ appointments: [appointment('2027-01-14T12:00:00.000Z'), appointment('2027-01-21T12:00:00.000Z')] })
      const user = await schedule(true)

      // Act
      await user.click(await screen.findByRole('button', { name: 'Agendar sem estas datas' }))

      // Assert
      await waitFor(() => expect(create).toHaveBeenLastCalledWith(expect.objectContaining({ skipBlocked: true, allowOverlap: false })))
      expect(await findToast(APPOINTMENT_MESSAGES.created(2))).toBeInTheDocument()
    })
  })
})
