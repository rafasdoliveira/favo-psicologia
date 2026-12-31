import { AUTH_MESSAGES } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appointmentsApi, patientsApi } from '@/lib/api'
import { remindersApi, scheduleBlocksApi } from '@/lib/schedule-api'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
import { appointment, PATIENTS } from './fixtures'
import { SchedulePage } from './SchedulePage'
import { OFFLINE, openAppointment } from './test-support'

const open = () => renderAt('/schedule?date=2026-12-30', '/schedule', <SchedulePage />)

// SPEC-031 · Remind the patients by e-mail
describe('answers of the reminders', () => {
  beforeEach(() => {
    wideScreen()
    vi.useFakeTimers({ now: new Date('2026-12-30T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [] })
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [] })
    vi.spyOn(remindersApi, 'markSeen').mockResolvedValue({})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each([
    ['confirmed', 'Maria Oliveira09:00, confirmou'],
    ['declined', 'Maria Oliveira09:00, não vai'],
  ] as const)('AC-16 · the schedule shows the answer "%s" beside the time', async (reminderAnswer, text) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [appointment('2026-12-31T12:00:00.000Z', { reminderAnswer })] })

    // Act
    open()

    // Assert
    expect(await screen.findByRole('link', { name: /Maria Oliveira/ })).toHaveTextContent(text)
  })

  it.each([
    ['confirmed', 'Confirmou'],
    ['declined', 'Não vai'],
  ] as const)('AC-16 · the page of the appointment shows the answer "%s"', async (reminderAnswer, text) => {
    // Act
    await openAppointment({
      ...appointment('2026-12-31T12:00:00.000Z', { id: 'a1', reminderAnswer }),
      notes: null,
      revision: 1,
      progressNoteId: null,
      receiptIssued: false, followingReceiptsIssued: 0,
    })

    // Assert
    expect(screen.getByText('Resposta ao lembrete').nextElementSibling).toHaveTextContent(text)
  })

  describe('AC-17 · who is not coming', () => {
    const BEATRIZ = { id: 'r1', appointmentId: 'a1', patientName: 'Beatriz Sampaio', byGuardian: false, start: '2026-12-31T12:00:00.000Z' }
    const THEO = { id: 'r2', appointmentId: 'a2', patientName: 'Theo Albuquerque', byGuardian: true, start: '2026-12-31T13:00:00.000Z' }
    const BEATRIZ_TEXT = 'Beatriz Sampaio avisou que não vai em 31/12.'
    const list = async () => within(await screen.findByRole('region', { name: 'Não vão comparecer' }))
    const seen = (text: string) => screen.getByRole('button', { name: `Já vi: ${text}` })

    it('AC-17 · lists them, each with the way to the appointment, and marks none by itself', async () => {
      // Arrange
      vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [BEATRIZ, THEO] })

      // Act
      open()

      // Assert
      const items = await list()
      expect(items.getByRole('link', { name: BEATRIZ_TEXT })).toHaveAttribute('href', '/schedule/a1')
      expect(items.getByRole('link', { name: 'O responsável avisou que Theo Albuquerque não vai em 31/12.' })).toHaveAttribute('href', '/schedule/a2')
      expect(remindersApi.markSeen).not.toHaveBeenCalled()
    })

    it('AC-17 · "Já vi" takes away only that one, and the focus goes to the list', async () => {
      // Arrange
      vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [BEATRIZ, THEO] })
      const { user } = open()
      await list()

      // Act
      await user.click(seen(BEATRIZ_TEXT))

      // Assert
      await waitFor(() => expect(screen.queryByText(BEATRIZ_TEXT)).not.toBeInTheDocument())
      expect(remindersApi.markSeen).toHaveBeenCalledWith(['r1'])
      expect(screen.getAllByRole('button', { name: /^Já vi/ })).toHaveLength(1)
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Não vão comparecer' })).toHaveFocus())
    })

    it('AC-17 · with the last one seen, the list leaves and the focus goes to the title of the page', async () => {
      // Arrange
      vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [BEATRIZ] })
      const { user } = open()
      await list()

      // Act
      await user.click(seen(BEATRIZ_TEXT))

      // Assert
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
      expect(screen.queryByRole('region', { name: 'Não vão comparecer' })).not.toBeInTheDocument()
    })

    it('AC-17 · changing the week keeps the list', async () => {
      // Arrange
      vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [BEATRIZ] })
      const { user } = open()
      await list()

      // Act
      await user.click(screen.getByRole('button', { name: 'Próxima semana' }))

      // Assert
      expect(await screen.findByText(BEATRIZ_TEXT)).toBeInTheDocument()
    })

    it('AC-17 · a failure to mark keeps it and says so', async () => {
      // Arrange
      vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [BEATRIZ] })
      vi.spyOn(remindersApi, 'markSeen').mockRejectedValue(OFFLINE)
      const { user } = open()
      await list()

      // Act
      await user.click(seen(BEATRIZ_TEXT))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
      expect(screen.getByText(BEATRIZ_TEXT)).toBeInTheDocument()
    })

    it('AC-17 · a failure to load is said, and trying again shows the list', async () => {
      // Arrange
      vi.spyOn(remindersApi, 'declined').mockRejectedValueOnce(OFFLINE).mockResolvedValue({ reminders: [BEATRIZ] })
      const { user } = open()

      // Act
      await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

      // Assert
      expect(await screen.findByText(BEATRIZ_TEXT)).toBeInTheDocument()
    })

    it('AC-17 · shows at most five and how many more there are', async () => {
      // Arrange
      const reminders = Array.from({ length: 7 }, (_, index) => ({ ...BEATRIZ, id: `r${index}` }))
      vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders })

      // Act
      open()

      // Assert
      const items = await list()
      expect(items.getAllByRole('listitem')).toHaveLength(5)
      expect(items.getByText('E mais 2.')).toBeInTheDocument()
    })
  })
})
