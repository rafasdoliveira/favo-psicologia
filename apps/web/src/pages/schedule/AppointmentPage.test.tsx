import { APPOINTMENT_MESSAGES } from '@favo/shared'
import { screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ListMemoryProvider } from '@/components/ListMemoryProvider'
import { ApiRequestError, appointmentsApi, patientsApi } from '@/lib/api'
import { remindersApi, scheduleBlocksApi } from '@/lib/schedule-api'
import { renderAt } from '@/test/render'
import { appointment, MARIA_ID, PATIENTS } from './fixtures'
import { AppointmentPage } from './AppointmentPage'
import { ScheduleRoutes } from './ScheduleRoutes'

function renderAppointment(id = 'a1') {
  return renderAt(`/schedule/${id}`, '/schedule/:id', <AppointmentPage />)
}

describe('AppointmentPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-20 · shows the appointment with its notes', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...appointment('2026-12-16T17:00:00.000Z'), notes: 'Primeira sessão', revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 })

    // Act
    renderAppointment()

    // Assert
    expect(await screen.findByRole('heading', { name: 'Maria Oliveira' })).toBeInTheDocument()
    expect(screen.getByText(/^Quarta, 16 de dezembro.*, das 14:00 às 14:50$/)).toBeInTheDocument()
    expect(screen.getByText('Primeira sessão')).toBeInTheDocument()
  })

  it('AC-20 · says the appointment was not found, with the way back', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockRejectedValue(
      new ApiRequestError(404, APPOINTMENT_MESSAGES.notFound, { message: APPOINTMENT_MESSAGES.notFound }),
    )

    // Act
    renderAppointment('outro')

    // Assert
    expect(await screen.findByText(APPOINTMENT_MESSAGES.notFound)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Agenda' })).toHaveAttribute('href', '/schedule')
  })
})

// SPEC-011 · Write and read progress notes
describe('progress note of the appointment', () => {
  const STARTED = { ...appointment('2026-12-16T17:00:00.000Z', { id: 'a1' }), notes: null, revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 }

  beforeEach(() => {
    // The minute it starts
    vi.useFakeTimers({ now: new Date('2026-12-16T17:00:00Z'), shouldAdvanceTime: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it.each([
    ['without a note leads to writing it', null, 'Escrever evolução', `/patients/${MARIA_ID}/notes/new?appointmentId=a1`],
    ['with a note leads to the notes', 'n1', 'Ver evoluções', `/patients/${MARIA_ID}/notes`],
  ])('AC-4 · a session that started %s', async (_, progressNoteId, name, href) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...STARTED, progressNoteId, needsNote: progressNoteId === null })

    // Act
    renderAppointment()

    // Assert
    const link = await screen.findByRole('link', { name: /evolu/i })
    expect(link).toHaveTextContent(name)
    expect(link).toHaveAttribute('href', href)
  })

  it.each([
    ['not started', { start: '2026-12-16T17:01:00.000Z' }],
    ['cancelled', { status: 'cancelled' as const }],
    ['cancelled after its note was written', { status: 'cancelled' as const, progressNoteId: 'n1' }],
  ])('AC-5 · a session %s has no link', async (_, changes) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...STARTED, ...changes })

    // Act
    renderAppointment()

    // Assert
    await screen.findByRole('heading', { name: 'Maria Oliveira' })
    expect(screen.queryByRole('link', { name: /evolu/i })).not.toBeInTheDocument()
  })
})

describe('SPEC-023, AC-18 · the way back and the patient', () => {
  const SESSION = { ...appointment('2026-12-16T17:00:00.000Z', { id: 'a1' }), notes: null, revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-18 · "Abrir ficha" opens the patient', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue(SESSION)

    // Act
    renderAppointment()

    // Assert
    expect(await screen.findByRole('link', { name: 'Abrir ficha' })).toHaveAttribute('href', `/patients/${MARIA_ID}`)
  })

  it.each([
    ['a note', { progressNoteId: 'n1' }, 'Evolução escrita'],
    ['a note to write', { needsNote: true }, 'Falta a evolução'],
  ])('AC-18 · a session that started with %s says it', async (_, changes, title) => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...SESSION, start: '2026-01-14T17:00:00.000Z', ...changes })

    // Act
    renderAppointment()

    // Assert
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  })

  it('AC-18 · of a record of another member, it does not say that the note is missing', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...SESSION, start: '2026-01-14T17:00:00.000Z', needsNote: false })

    // Act
    renderAppointment()

    // Assert
    await screen.findByRole('link', { name: 'Abrir ficha' })
    expect(screen.queryByRole('region', { name: 'Evolução' })).not.toBeInTheDocument()
  })

  it('AC-18 · "Agenda" goes back to the schedule as it was left', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue(SESSION)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [SESSION] })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [] })
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [] })
    const address = `/schedule?view=day&date=2026-12-16&patientId=${MARIA_ID}`
    const { user } = renderAt(address, '*', <ListMemoryProvider><ScheduleRoutes /></ListMemoryProvider>)
    await user.click(await screen.findByRole('link', { name: /Maria Oliveira/ }))

    // Act
    await user.click(await screen.findByRole('link', { name: 'Agenda' }))

    // Assert
    expect(screen.getByTestId('path').textContent).toBe(address)
  })
})
