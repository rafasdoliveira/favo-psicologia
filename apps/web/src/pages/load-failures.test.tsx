import { APPOINTMENT_MESSAGES, AUTH_MESSAGES } from '@favo/shared'
import type { Appointment } from '@favo/shared'
import { screen } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, appointmentsApi, billingApi, careApi, documentsApi, patientsApi, progressNotesApi } from '@/lib/api'
import { remindersApi, scheduleBlocksApi, scheduleSettingsApi } from '@/lib/schedule-api'
import { renderAt } from '@/test/render'
import { NEW_CARE } from './care/fixtures'
import { NO_DOCUMENTS } from './documents/fixtures'
import { billingList, NO_TOTALS } from './finances/fixtures'
import { adultSummary, child, page } from './patients/fixtures'
import { PatientDrawer } from './patients/PatientDrawer'
import { PatientRoutes } from './patients/PatientRoutes'
import { PatientsPage } from './patients/PatientsPage'
import { NOT_STARTED, progressNoteList } from './records/fixtures'
import { NewAppointmentDrawer } from './schedule/NewAppointmentDrawer'
import { AppointmentPage } from './schedule/AppointmentPage'
import { NO_SETTINGS } from './schedule/block-fixtures'
import { appointment } from './schedule/fixtures'
import { SchedulePage } from './schedule/SchedulePage'
import { OFFLINE } from './schedule/test-support'

const SESSION: Appointment = { ...appointment('2026-12-16T17:00:00.000Z', { id: 'a1' }), notes: null, revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 }

/** The read that fails until the connection is back, and then answers. */
const patients = {
  fail: () => vi.spyOn(patientsApi, 'list').mockRejectedValue(OFFLINE),
  answer: () => vi.mocked(patientsApi.list).mockResolvedValue(page([adultSummary])),
}
const patient = {
  fail: () => vi.spyOn(patientsApi, 'get').mockRejectedValue(OFFLINE),
  answer: () => vi.mocked(patientsApi.get).mockResolvedValue(child),
}
const session = {
  fail: () => vi.spyOn(appointmentsApi, 'get').mockRejectedValue(OFFLINE),
  answer: () => vi.mocked(appointmentsApi.get).mockResolvedValue(SESSION),
}
const schedule = {
  fail: () => {
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary]))
    vi.spyOn(appointmentsApi, 'list').mockRejectedValue(OFFLINE)
  },
  answer: () => vi.mocked(appointmentsApi.list).mockResolvedValue({ appointments: [] }),
}

// #64 · What did not load says so, with the way to try again
async function offersMaria(user: UserEvent) {
  await user.click(screen.getByLabelText('Paciente'))
  return screen.findByRole('option', { name: 'Maria Oliveira' })
}

describe('screens that did not load', () => {
  beforeEach(() => {
    // The sections of the page of the patient, which read by themselves
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    vi.spyOn(careApi, 'get').mockResolvedValue(NEW_CARE)
    vi.spyOn(documentsApi, 'list').mockResolvedValue(NO_DOCUMENTS)
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [] })
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [] })
    vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue(NO_SETTINGS)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    ['the patients', '/patients', '/patients', PatientsPage, patients, () => screen.findByRole('link', { name: /Maria Oliveira/ })],
    ['the record', '/patients/p2', '*', PatientRoutes, patient, () => screen.findByRole('heading', { name: 'Lucas Lima' })],
    ['the edit of a patient', '/patients/p2/edit', '/patients/:id/edit', PatientDrawer, patient, () => screen.findByDisplayValue('Lucas Lima')],
    ['the schedule', '/schedule', '/schedule', SchedulePage, schedule, () => screen.findByText(APPOINTMENT_MESSAGES.emptyDay)],
    ['an appointment', '/schedule/a1', '/schedule/:id', AppointmentPage, session, () => screen.findByRole('heading', { name: SESSION.patientName })],
    ['the patients of a new appointment', '/schedule/new', '/schedule/new', NewAppointmentDrawer, patients, offersMaria],
  ])('%s can be tried again', async (_, path, route, Page, read, findLoaded) => {
    // Arrange
    read.fail()
    const { user } = renderAt(path, route, <Page />)
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    read.answer()

    // Act
    await user.click(retry)

    // Assert
    expect(await findLoaded(user)).toBeInTheDocument()
    expect(screen.queryByText(AUTH_MESSAGES.unexpected)).not.toBeInTheDocument()
  })
})
