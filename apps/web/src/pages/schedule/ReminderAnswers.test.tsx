import { screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appointmentsApi, patientsApi } from '@/lib/api'
import { remindersApi, scheduleBlocksApi } from '@/lib/schedule-api'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { appointment, PATIENTS } from './fixtures'
import { SchedulePage } from './SchedulePage'
import { openAppointment } from './test-support'

const open = () => renderAt('/schedule?date=2026-12-30', '/schedule', <SchedulePage />)

// SPEC-031 · Remind the patients by e-mail
describe('answers of the reminders', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [] })
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [] })
    vi.spyOn(remindersApi, 'markSeen').mockResolvedValue({})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each([
    ['confirmed', '09:00–09:50, confirmou · Maria Oliveira'],
    ['declined', '09:00–09:50, não vai · Maria Oliveira'],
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
      receiptIssued: false,
    })

    // Assert
    expect(screen.getByText('Resposta ao lembrete').nextElementSibling).toHaveTextContent(text)
  })

  it('AC-17 · says once who is not coming', async () => {
    // Arrange
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({
      reminders: [
        { id: 'r1', patientName: 'Beatriz Sampaio', byGuardian: false, start: '2026-12-31T12:00:00.000Z' },
        { id: 'r2', patientName: 'Theo Albuquerque', byGuardian: true, start: '2026-12-31T13:00:00.000Z' },
      ],
    })

    // Act
    open()

    // Assert
    expect(await findToast('Beatriz Sampaio avisou que não vai em 31/12.')).toBeInTheDocument()
    expect(await findToast('O responsável avisou que Theo Albuquerque não vai em 31/12.')).toBeInTheDocument()
    await waitFor(() => expect(remindersApi.markSeen).toHaveBeenCalledWith(['r1', 'r2']))
    expect(remindersApi.markSeen).toHaveBeenCalledTimes(1)
  })
})
