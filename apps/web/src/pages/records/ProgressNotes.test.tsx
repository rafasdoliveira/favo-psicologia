import { AUTH_MESSAGES, PATIENT_MESSAGES, PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import type { Appointment, ProgressNote } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { anamnesesApi, ApiRequestError, appointmentsApi, billingApi, careApi, documentsApi, patientsApi, progressNotesApi } from '@/lib/api'
import { NEW_CARE } from '@/pages/care/fixtures'
import { NO_DOCUMENTS } from '@/pages/documents/fixtures'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { child } from '@/pages/patients/fixtures'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { appointment } from '@/pages/schedule/fixtures'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { incomplete, NOT_STARTED, progressNote, progressNoteList } from './fixtures'
import { choose } from '@/test/choose'

const APPOINTMENT_ID = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d'
const TEXT = 'Brincou com os bonecos.\n\nFalou da escola.'

function refused(status: number, message: string, fields?: Record<string, string>) {
  return new ApiRequestError(status, message, { message, ...(fields ? { fields } : {}) })
}

function open(path: string) {
  return renderAt(
    path,
    '*',
    <UnsavedChangesProvider>
      <PatientRoutes />
    </UnsavedChangesProvider>,
  )
}

async function openForm(query = '') {
  const view = open(`/patients/p2/notes/new${query}`)
  await screen.findByLabelText('Evolução')
  return view
}

const path = () => screen.getByTestId('path').textContent
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => screen.getByRole('button', { name: 'Salvar evolução' })
const sent = (call = 0) => vi.mocked(progressNotesApi.write).mock.calls[call][1]

// SPEC-011 · Write and read progress notes
describe('progress notes', () => {
  beforeEach(() => {
    // 23:30 of 15/12 in Brasília
    vi.useFakeTimers({ now: new Date('2026-12-16T02:30:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete())
    vi.spyOn(careApi, 'get').mockResolvedValue(NEW_CARE)
    vi.spyOn(documentsApi, 'list').mockResolvedValue(NO_DOCUMENTS)
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(progressNotesApi, 'appointments').mockResolvedValue({
      appointments: [{ id: APPOINTMENT_ID, start: '2026-12-09T17:00:00.000Z', type: 'parent_guidance' }],
    })
    vi.spyOn(progressNotesApi, 'write').mockImplementation(async (_, input) => {
      const written = progressNote(15, { text: input.text, appointmentId: input.appointmentId ?? null })
      vi.mocked(progressNotesApi.list).mockResolvedValue(progressNoteList([written]))
      return written
    })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('writing', () => {
    it('AC-1 · is reached from the page of the patient', async () => {
      // Arrange
      const { user } = open('/patients/p2')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Escrever evolução' }))

      // Assert
      expect(await screen.findByLabelText('Evolução')).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/notes/new')
    })

    it('AC-1 · saves and opens the notes with the message', async () => {
      // Arrange
      const { user } = await openForm()
      type('Data', '14/12/2026')
      type('Horário', '09:30')
      type('Evolução', TEXT)

      // Act
      await user.click(save())

      // Assert
      expect(await findToast(PROGRESS_NOTE_MESSAGES.saved)).toBeInTheDocument()
      await waitFor(() => expect(path()).toBe('/patients/p2/notes'))
      expect(await screen.findByText(/Brincou com os bonecos/)).toBeInTheDocument()
      expect(progressNotesApi.write).toHaveBeenCalledExactlyOnceWith('p2', {
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        date: '2026-12-14',
        time: '09:30',
        text: TEXT,
        appointmentId: null,
      })
    })

    it('AC-2 · opens with now, in Brasília, and no appointment', async () => {
      // Act
      await openForm()

      // Assert
      expect(screen.getByLabelText('Data')).toHaveValue('15/12/2026')
      expect(screen.getByLabelText('Horário')).toHaveValue('23:30')
      expect(screen.getByLabelText('Atendimento')).toHaveTextContent('Sem atendimento')
    })

    it('AC-3 · choosing a session takes its date and time', async () => {
      // Arrange
      const { user } = await openForm()

      // Act
      await choose(user, 'Atendimento', '09/12/2026, 14:00 · Orientação parental')

      // Assert
      expect(screen.getByLabelText('Data')).toHaveValue('09/12/2026')
      expect(screen.getByLabelText('Horário')).toHaveValue('14:00')
    })

    it('AC-3 · the date and time can be changed, and the note goes linked', async () => {
      // Arrange
      const { user } = await openForm()
      await choose(user, 'Atendimento', '09/12/2026, 14:00 · Orientação parental')
      type('Horário', '14:20')
      type('Evolução', TEXT)

      // Act
      await user.click(save())

      // Assert
      await waitFor(() => expect(progressNotesApi.write).toHaveBeenCalled())
      expect(sent()).toMatchObject({ appointmentId: APPOINTMENT_ID, date: '2026-12-09', time: '14:20' })
    })

    const OLD: Appointment = {
      ...appointment('2026-01-07T12:00:00.000Z', { id: '7d3f0c62-2a4b-4c1e-9a55-1f2d3c4b5a69', patientId: 'p2' }),
      notes: null,
      revision: 1,
      progressNoteId: null,
      receiptIssued: false, followingReceiptsIssued: 0,
    }

    it('AC-4 · opens with the appointment of the address, even out of the list', async () => {
      // Arrange
      vi.spyOn(appointmentsApi, 'get').mockResolvedValue(OLD)

      // Act
      await openForm(`?appointmentId=${OLD.id}`)

      // Assert
      expect(screen.getByLabelText('Atendimento')).toHaveTextContent('07/01/2026, 09:00 · Atendimento')
      expect(screen.getByLabelText('Data')).toHaveValue('07/01/2026')
      expect(screen.getByLabelText('Horário')).toHaveValue('09:00')
    })

    it.each([
      ['of another patient', { patientId: 'p1' }, PROGRESS_NOTE_MESSAGES.appointment],
      ['cancelled', { status: 'cancelled' as const }, PROGRESS_NOTE_MESSAGES.appointment],
      ['not started', { start: '2026-12-16T12:00:00.000Z' }, PROGRESS_NOTE_MESSAGES.appointment],
      ['with a note', { progressNoteId: 'n1' }, PROGRESS_NOTE_MESSAGES.appointmentTaken],
    ])('AC-4 · an appointment %s in the address is not chosen, and says why', async (_, changes, message) => {
      // Arrange
      vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...OLD, ...changes })

      // Act
      await openForm(`?appointmentId=${OLD.id}`)

      // Assert
      expect(screen.getByLabelText('Atendimento')).toHaveTextContent('Sem atendimento')
      expect(screen.getByLabelText('Atendimento')).toHaveAccessibleDescription(message)
    })

    it.each([
      ['cannot be read again', () => Promise.reject(OFFLINE)],
      ['was cancelled meanwhile', () => Promise.resolve({ ...OLD, status: 'cancelled' as const })],
    ])('AC-18 · coming back to the tab when the appointment %s keeps the form as it is', async (_, answer) => {
      // Arrange
      vi.spyOn(appointmentsApi, 'get').mockResolvedValueOnce(OLD).mockImplementation(answer)
      await openForm(`?appointmentId=${OLD.id}`)
      type('Evolução', TEXT)

      // Act
      await act(async () => {
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
        await vi.advanceTimersByTimeAsync(10_000)
      })

      // Assert
      expect(screen.getByLabelText('Evolução')).toHaveValue(TEXT)
      expect(screen.getByLabelText('Atendimento')).toHaveTextContent('07/01/2026, 09:00 · Atendimento')
    })

    it('AC-4 · an appointment that does not exist is not chosen, and says why', async () => {
      // Arrange
      vi.spyOn(appointmentsApi, 'get').mockRejectedValue(refused(404, 'Atendimento não encontrado.'))

      // Act
      await openForm('?appointmentId=outro')

      // Assert
      expect(screen.getByLabelText('Atendimento')).toHaveAccessibleDescription(PROGRESS_NOTE_MESSAGES.appointment)
    })

    it.each([
      ['page', '/patients/p2', 'Últimas evoluções'],
      ['form', '/patients/p2/notes/new', null],
    ])('AC-6 · without an anamnesis, the %s leads to it first', async (_, address, region) => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)

      // Act
      open(address)

      // Assert
      const message = await screen.findByText(PROGRESS_NOTE_MESSAGES.anamnesisFirst)
      const scope = within(region ? screen.getByRole('region', { name: region }) : message.parentElement!.parentElement!)
      expect(scope.getByRole('link', { name: 'Preencher anamnese' })).toHaveAttribute('href', '/patients/p2/anamnesis?model=choose')
      expect(screen.queryByLabelText('Evolução')).not.toBeInTheDocument()
    })

    it('AC-8 · shows the message of each field without sending', async () => {
      // Arrange
      const { user } = await openForm()
      type('Data', '16/12/2026')

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.invalidData)).toBeInTheDocument()
      expect(screen.getByLabelText('Data')).toHaveAccessibleDescription(PROGRESS_NOTE_MESSAGES.future)
      expect(screen.getByLabelText('Evolução')).toHaveAccessibleDescription(PROGRESS_NOTE_MESSAGES.text)
      expect(progressNotesApi.write).not.toHaveBeenCalled()
    })

    it('AC-9 · shows the refusal of the API under the field and keeps what was typed', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'write').mockRejectedValue(
        refused(400, AUTH_MESSAGES.invalidData, { appointmentId: PROGRESS_NOTE_MESSAGES.appointment }),
      )
      const { user } = await openForm()
      type('Evolução', TEXT)

      // Act
      await user.click(save())

      // Assert
      await waitFor(() => expect(screen.getByLabelText('Atendimento')).toHaveAccessibleDescription(PROGRESS_NOTE_MESSAGES.appointment))
      expect(screen.getByLabelText('Evolução')).toHaveValue(TEXT)
    })

    it('AC-10 · says that the appointment already has a note and keeps what was typed', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'write').mockRejectedValue(refused(409, PROGRESS_NOTE_MESSAGES.appointmentTaken))
      const { user } = await openForm()
      type('Evolução', TEXT)

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(PROGRESS_NOTE_MESSAGES.appointmentTaken)).toBeInTheDocument()
      expect(screen.getByLabelText('Evolução')).toHaveValue(TEXT)
    })

    it('AC-11 · says that the note was already saved and keeps what was typed', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'write').mockRejectedValue(refused(409, PROGRESS_NOTE_MESSAGES.alreadySaved))
      const { user } = await openForm()
      type('Evolução', TEXT)

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(PROGRESS_NOTE_MESSAGES.alreadySaved)).toBeInTheDocument()
      expect(screen.getByLabelText('Evolução')).toHaveValue(TEXT)
    })

    it('AC-11 · trying again sends the same id', async () => {
      // Arrange
      vi.mocked(progressNotesApi.write).mockRejectedValueOnce(OFFLINE)
      const { user } = await openForm()
      type('Evolução', TEXT)
      await user.click(save())
      await screen.findByText(AUTH_MESSAGES.unexpected)

      // Act
      await user.click(save())

      // Assert
      await waitFor(() => expect(path()).toBe('/patients/p2/notes'))
      expect(sent(1)).toEqual(sent(0))
    })

    it('AC-18 · without a connection, the save fails at once instead of waiting to be sent later', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'write').mockRejectedValue(OFFLINE)
      const { user } = await openForm()
      type('Evolução', TEXT)
      onlineManager.setOnline(false)

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Evolução')).toBeEnabled()
    })

    it.each(FAILURES)('AC-18 · %s keeps what was typed', async (_, failure) => {
      // Arrange
      vi.spyOn(progressNotesApi, 'write').mockRejectedValue(failure)
      const { user } = await openForm()
      type('Evolução', TEXT)

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Evolução')).toHaveValue(TEXT)
    })
  })

  describe('leaving', () => {
    it('AC-12 · a link asks before losing the text', async () => {
      // Arrange
      const { user } = await openForm()
      type('Evolução', TEXT)

      // Act
      await user.click(screen.getByRole('link', { name: 'Lucas Lima' }))

      // Assert
      const dialog = screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })
      expect(dialog).toHaveAccessibleDescription('O texto digitado será perdido.')
      expect(within(dialog).getAllByRole('button').map((button) => button.textContent)).toEqual(['Sair sem salvar', 'Continuar escrevendo'])
      expect(path()).toBe('/patients/p2/notes/new')
    })

    it.each([
      ['Continuar escrevendo', '/patients/p2/notes/new'],
      ['Sair sem salvar', '/patients/p2'],
    ])('AC-12 · "%s" ends in %s', async (choice, target) => {
      // Arrange
      const { user } = await openForm()
      type('Evolução', TEXT)
      await user.click(screen.getByRole('link', { name: 'Lucas Lima' }))

      // Act
      await user.click(screen.getByRole('button', { name: choice }))

      // Assert
      await waitFor(() => expect(path()).toBe(target))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it.each([
      ['asks with text', TEXT, true],
      ['does not ask without text', '', false],
    ])('AC-12 · closing the tab %s', async (_, text, asks) => {
      // Arrange
      await openForm()
      type('Evolução', text)
      const event = new Event('beforeunload', { cancelable: true })

      // Act
      act(() => void window.dispatchEvent(event))

      // Assert
      expect(event.defaultPrevented).toBe(asks)
    })

    it('a save that ends after leaving does not pull her back', async () => {
      // Arrange
      let finishSave: (written: ProgressNote) => void = () => {}
      vi.spyOn(progressNotesApi, 'write').mockReturnValue(new Promise((resolve) => (finishSave = resolve)))
      const { user } = await openForm()
      type('Evolução', TEXT)
      await user.click(save())
      await user.click(screen.getByRole('link', { name: 'Lucas Lima' }))
      await user.click(screen.getByRole('button', { name: 'Sair sem salvar' }))
      await waitFor(() => expect(path()).toBe('/patients/p2'))

      // Act
      await act(async () => finishSave(progressNote(15)))

      // Assert
      expect(path()).toBe('/patients/p2')
    })
  })

  describe('reading', () => {
    it('AC-13 · lists each note with date, time, whole text and its appointment', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockResolvedValue(
        progressNoteList([progressNote(9, { text: TEXT, appointmentId: 'a1' }), progressNote(2)]),
      )

      // Act
      open('/patients/p2/notes')

      // Assert
      const [first, second] = await screen.findAllByRole('article')
      expect(within(first).getByRole('heading', { name: '09/12/2026, 14:00' })).toBeInTheDocument()
      const text = within(first).getByText(/Brincou com os bonecos/)
      expect(text.textContent).toBe(TEXT)
      expect(text).toHaveClass('whitespace-pre-wrap')
      expect(within(first).getByRole('link', { name: 'Ver atendimento' })).toHaveAttribute('href', '/schedule/a1')
      expect(within(second).getByRole('heading', { name: '02/12/2026, 14:00' })).toBeInTheDocument()
      expect(within(second).queryByRole('link', { name: 'Ver atendimento' })).not.toBeInTheDocument()
    })

    it('#94 · groups the notes of the page by the month of the session, the most recent first', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockResolvedValue(
        progressNoteList([progressNote(9), progressNote(2), progressNote(25, { id: 'n-nov', sessionAt: '2026-11-25T17:00:00.000Z' })]),
      )

      // Act
      open('/patients/p2/notes')

      // Assert
      const [december, november] = await screen.findAllByRole('region', { name: /de 2026$/ })
      expect(december).toHaveAccessibleName('dezembro de 2026')
      expect(within(december).getAllByRole('heading', { level: 4 }).map((item) => item.textContent)).toEqual(['09/12/2026, 14:00', '02/12/2026, 14:00'])
      expect(november).toHaveAccessibleName('novembro de 2026')
      expect(within(november).getByRole('heading', { level: 4 })).toHaveTextContent('25/11/2026, 14:00')
      expect(within(within(december).getAllByRole('article')[0]).getByText('quarta-feira')).toBeInTheDocument()
    })

    it('#94 · a session late on the last night of a month belongs to that month in Brasília', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList([progressNote(1, { sessionAt: '2026-12-01T01:30:00.000Z' })]))

      // Act
      open('/patients/p2/notes')

      // Assert
      const [month] = await screen.findAllByRole('region', { name: /de 2026$/ })
      expect(month).toHaveAccessibleName('novembro de 2026')
      expect(within(month).getByRole('heading', { level: 4 })).toHaveTextContent('30/11/2026, 22:30')
    })

    it('#94 · the summary shows how many notes there are and the first and last sessions, without any text', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockImplementation(async (_, { page, size }) => {
        if (size === 1) return progressNoteList([page === 1 ? progressNote(16) : progressNote(3, { sessionAt: '2026-03-03T17:00:00.000Z' })], { total: 23, page, size })
        return progressNoteList([progressNote(16), progressNote(9)], { total: 23, page, size })
      })

      // Act
      open('/patients/p2/notes')

      // Assert
      const summary = await screen.findByRole('list', { name: 'Resumo das evoluções' })
      await waitFor(() => expect(within(summary).getByText('03/03/2026')).toBeInTheDocument())
      expect(within(summary).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'Evoluções23em 10 meses',
        'Primeira sessão03/03/2026terça-feira',
        'Última sessão16/12/2026quarta-feira',
      ])
      expect(progressNotesApi.list).toHaveBeenCalledWith('p2', { page: 23, size: 1 })
    })

    it('SPEC-022 AC-23 · without an anamnesis, the tab leads to it first', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)

      // Act
      open('/patients/p2/notes')

      // Assert
      expect(await screen.findByText(PROGRESS_NOTE_MESSAGES.anamnesisFirst)).toBeInTheDocument()
      expect(screen.queryByText('Nenhuma evolução ainda.')).not.toBeInTheDocument()
    })

    it('SPEC-022 AC-23 · a first session that does not load says so instead of waiting forever', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockImplementation(async (_, { page, size }) => {
        if (size === 1 && page > 1) throw OFFLINE
        return progressNoteList([progressNote(9)], { total: 23, page, size })
      })

      // Act
      open('/patients/p2/notes')

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })).toBeInTheDocument()
      expect(screen.getByText('Sessão do dia 9.')).toBeInTheDocument()
    })

    it('SPEC-022 AC-23 · a last session of today says so', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList([progressNote(15)]))

      // Act
      open('/patients/p2/notes')

      // Assert
      const summary = await screen.findByRole('list', { name: 'Resumo das evoluções' })
      expect(within(summary).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'Evoluções1em 1 mês',
        'Primeira sessão15/12/2026hoje',
        'Última sessão15/12/2026hoje',
      ])
    })

    it('AC-14 · shows 10 and goes to the next ones', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockImplementation(async (_, { page }) =>
        progressNoteList([progressNote(page === 1 ? 9 : 2)], { total: 11, page }),
      )
      const { user } = open('/patients/p2/notes')
      await screen.findByText('1 de 2')

      // Act
      await user.click(screen.getByRole('button', { name: 'Próxima página' }))

      // Assert
      expect(await screen.findByText('Sessão do dia 2.')).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/notes?page=2')
      expect(screen.getByRole('button', { name: 'Página anterior' })).toBeEnabled()
      // The summary asks for its own pages, of one note each
      expect(progressNotesApi.list).toHaveBeenCalledWith('p2', { page: 2, size: 10 })
    })

    it('AC-14 · a page past the end shows the last one', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockImplementation(async (_, { page }) =>
        progressNoteList(page === 2 ? [progressNote(2)] : [], { total: 11, page }),
      )

      // Act
      open('/patients/p2/notes?page=9')

      // Assert
      expect(await screen.findByText('Sessão do dia 2.')).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/notes?page=2')
    })

    it('AC-15 · says there is none yet', async () => {
      // Act
      open('/patients/p2/notes')

      // Assert
      expect(await screen.findByText('Nenhuma evolução ainda.')).toBeInTheDocument()
    })

    it('SPEC-022 AC-16 · the page of the patient has the latest notes and the way to all of them', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockResolvedValue(
        progressNoteList([progressNote(15), progressNote(9), progressNote(2, { sessionAt: '2025-12-28T17:00:00.000Z' })], { total: 23 }),
      )

      // Act
      open('/patients/p2')

      // Assert
      const section = within(await screen.findByRole('region', { name: 'Últimas evoluções' }))
      const days = await section.findAllByRole('heading', { level: 3 })
      expect(days.map((day) => day.textContent)).toEqual(['Hoje, 15 de dezembro', '9 de dezembro', '28 de dezembro de 2025'])
      expect(section.getByText('Sessão do dia 9.')).toHaveClass('line-clamp-3')
      expect(section.getByRole('link', { name: 'Ver todas as evoluções' })).toHaveAttribute('href', '/patients/p2/notes')
      expect(progressNotesApi.list).toHaveBeenCalledWith('p2', { page: 1, size: 3 })
    })

    it('SPEC-022 AC-17 · without notes, the page of the patient says so', async () => {
      // Act
      open('/patients/p2')

      // Assert
      const section = within(await screen.findByRole('region', { name: 'Últimas evoluções' }))
      expect(await section.findByText('Nenhuma evolução ainda.')).toBeInTheDocument()
    })
  })

  describe('errors and access', () => {
    it('#144 · another size that does not load puts the focus on the title, also when trying again', async () => {
      // Arrange
      wideScreen()
      let failing = false
      vi.mocked(progressNotesApi.list).mockImplementation(async (_, query) => {
        if (failing) throw OFFLINE
        return progressNoteList([progressNote(1)], { total: 45, page: query.page, size: query.size })
      })
      const { user } = open('/patients/p2/notes')
      await screen.findByText('1 a 10 de 45')
      failing = true
      await choose(user, 'Itens por página', '20')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })
      const title = screen.getByRole('heading', { name: 'Evoluções' })
      await waitFor(() => expect(title).toHaveFocus())
      failing = false

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByText('1 a 20 de 45')).toBeInTheDocument()
      expect(title).toHaveFocus()
    })

    it.each([
      ['list', '/patients/p2/notes'],
      ['section of the patient', '/patients/p2'],
    ])('AC-18 · the %s that does not load can be tried again', async (_, address) => {
      // Arrange
      // Twice: a failure of the network is tried again once by itself
      vi.mocked(progressNotesApi.list).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = open(address)
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByText('Nenhuma evolução ainda.')).toBeInTheDocument()
      expect(screen.queryByText(AUTH_MESSAGES.unexpected)).not.toBeInTheDocument()
    })

    it.each(['/patients/p2/notes', '/patients/p2/notes/new'])('AC-19 · %s says the patient was not found', async (address) => {
      // Arrange
      const notFound = refused(404, PATIENT_MESSAGES.notFound)
      vi.spyOn(patientsApi, 'get').mockRejectedValue(notFound)
      vi.spyOn(anamnesesApi, 'get').mockRejectedValue(notFound)
      vi.spyOn(progressNotesApi, 'list').mockRejectedValue(notFound)
      vi.spyOn(progressNotesApi, 'appointments').mockRejectedValue(notFound)

      // Act
      open(address)

      // Assert
      expect(await screen.findByText(PATIENT_MESSAGES.notFound)).toBeInTheDocument()
      expect(screen.queryByLabelText('Evolução')).not.toBeInTheDocument()
    })

    it.each(['/patients/p2/notes', '/patients/p2/notes/new', '/patients/p2'])('AC-20 · %s says who can see them', async (address) => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockRejectedValue(refused(403, PROGRESS_NOTE_MESSAGES.notYours))
      vi.spyOn(progressNotesApi, 'appointments').mockRejectedValue(refused(403, PROGRESS_NOTE_MESSAGES.notYours))

      // Act
      open(address)

      // Assert
      expect(await screen.findByText(PROGRESS_NOTE_MESSAGES.notYours)).toBeInTheDocument()
      expect(screen.queryByLabelText('Evolução')).not.toBeInTheDocument()
    })

    it('AC-23 · keeps no text in the browser', async () => {
      // Arrange
      const stored = vi.spyOn(Storage.prototype, 'setItem')
      const openDatabase = vi.fn<IDBFactory['open']>()
      vi.stubGlobal('indexedDB', { open: openDatabase })
      const { user } = await openForm()
      type('Evolução', TEXT)

      // Act
      await user.click(save())

      // Assert
      await findToast(PROGRESS_NOTE_MESSAGES.saved)
      expect(stored).not.toHaveBeenCalled()
      expect(openDatabase).not.toHaveBeenCalled()
    })
  })
})
