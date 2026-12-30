import { AUTH_MESSAGES, PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import type { Appointment, ProgressNote, ProgressNoteVersion } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { progressNoteKeys } from '@/hooks/queryKeys'
import { ApiRequestError, appointmentsApi, patientsApi, progressNotesApi } from '@/lib/api'
import { child } from '@/pages/patients/fixtures'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { appointment } from '@/pages/schedule/fixtures'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { progressNote, progressNoteList } from './fixtures'

const APPOINTMENT_ID = '1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d'
const NOTE = progressNote(9, { id: 'n9', text: 'Brincou com os bonecos.' })
// 09:05 of 17/12 in Brasília
const CORRECTED = { ...NOTE, text: 'Brincou com os carrinhos.', version: 2, correctedAt: '2026-12-17T12:05:00.000Z' }

const VERSIONS: ProgressNoteVersion[] = [
  { number: 3, date: '2026-12-09', time: '14:00', text: 'Terceira.\n\nCom linhas.', appointmentId: null, savedAt: '2026-12-17T12:05:00.000Z', replacedAt: null },
  { number: 2, date: '2026-12-09', time: '14:00', text: 'Segunda.', appointmentId: null, savedAt: '2026-12-16T15:40:00.000Z', replacedAt: '2026-12-17T12:05:00.000Z' },
  { number: 1, date: '2026-12-08', time: '10:00', text: 'Primeira.', appointmentId: null, savedAt: '2026-12-16T01:30:00.000Z', replacedAt: '2026-12-16T15:40:00.000Z' },
]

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

async function openForm() {
  const view = open('/patients/p2/notes/n9/edit')
  await screen.findByLabelText('Evolução')
  return view
}

const path = () => screen.getByTestId('path').textContent
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => screen.getByRole('button', { name: 'Salvar correção' })

// SPEC-012 · Correct a progress note
describe('progress note correction', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-17T12:05:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList([NOTE]))
    vi.spyOn(progressNotesApi, 'get').mockResolvedValue(NOTE)
    vi.spyOn(progressNotesApi, 'appointments').mockResolvedValue({ appointments: [] })
    vi.spyOn(progressNotesApi, 'versions').mockResolvedValue({ versions: VERSIONS })
    vi.spyOn(progressNotesApi, 'correct').mockImplementation(async () => {
      vi.mocked(progressNotesApi.list).mockResolvedValue(progressNoteList([CORRECTED]))
      return CORRECTED
    })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('correcting', () => {
    it('AC-1 · "Corrigir" opens the note as it is', async () => {
      // Arrange
      const { user } = open('/patients/p2/notes')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Corrigir' }))

      // Assert
      expect(await screen.findByLabelText('Evolução')).toHaveValue('Brincou com os bonecos.')
      expect(screen.getByLabelText('Data')).toHaveValue('09/12/2026')
      expect(screen.getByLabelText('Horário')).toHaveValue('14:00')
      expect(screen.getByLabelText('Atendimento')).toHaveTextContent('Sem atendimento')
      expect(path()).toBe('/patients/p2/notes/n9/edit')
    })

    it('AC-1 · saves and opens the list with the new text and the message', async () => {
      // Arrange
      const { user } = await openForm()
      type('Evolução', 'Brincou com os carrinhos.')

      // Act
      await user.click(save())

      // Assert
      // Not the text first: the form still has it while the list loads
      expect(await screen.findByText('Corrigida em 17/12/2026 às 09:05')).toBeInTheDocument()
      expect(screen.getByText('Brincou com os carrinhos.')).toBeInTheDocument()
      expect(await findToast('Correção salva. O texto anterior continua no histórico.')).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/notes')
      expect(progressNotesApi.correct).toHaveBeenCalledExactlyOnceWith('p2', 'n9', {
        version: 1,
        date: '2026-12-09',
        time: '14:00',
        text: 'Brincou com os carrinhos.',
        appointmentId: null,
      })
    })

    it.each(['Salvar correção', 'Cancelar', 'Voltar para as evoluções'])('AC-1 · "%s" goes back to the page of the list she came from', async (name) => {
      // Arrange
      vi.mocked(progressNotesApi.list).mockImplementation(async (_, { page }) => progressNoteList([NOTE], { total: 11, page }))
      const { user } = open('/patients/p2/notes?page=2')
      await user.click(await screen.findByRole('link', { name: 'Corrigir' }))
      await screen.findByLabelText('Evolução')

      // Act
      await user.click(screen.getByRole(name === 'Salvar correção' ? 'button' : 'link', { name }))

      // Assert
      await waitFor(() => expect(path()).toBe('/patients/p2/notes?page=2'))
    })

    it('AC-4 · a note never corrected shows neither its history nor when it was corrected', async () => {
      // Act
      open('/patients/p2/notes')

      // Assert
      await screen.findByRole('link', { name: 'Corrigir' })
      expect(screen.queryByRole('link', { name: 'Ver histórico' })).not.toBeInTheDocument()
      expect(screen.queryByText(/Corrigida em/)).not.toBeInTheDocument()
    })

    it('AC-5 · says that nothing changed', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'correct').mockRejectedValue(refused(400, PROGRESS_NOTE_MESSAGES.unchanged))
      const { user } = await openForm()

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText('Nada foi alterado.')).toBeInTheDocument()
    })

    it('AC-6 · shows the message of each field without sending', async () => {
      // Arrange
      const { user } = await openForm()
      type('Data', '18/12/2026')
      type('Evolução', ' ')

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.invalidData)).toBeInTheDocument()
      expect(screen.getByLabelText('Data')).toHaveAccessibleDescription(PROGRESS_NOTE_MESSAGES.future)
      expect(screen.getByLabelText('Evolução')).toHaveAccessibleDescription(PROGRESS_NOTE_MESSAGES.text)
      expect(progressNotesApi.correct).not.toHaveBeenCalled()
    })

    describe('with an appointment cancelled after the note', () => {
      beforeEach(() => {
        const cancelled: Appointment = {
          ...appointment('2026-12-08T17:00:00.000Z', { id: APPOINTMENT_ID, patientId: 'p2', status: 'cancelled' }),
          notes: null,
          revision: 1,
          progressNoteId: 'n9',
          receiptIssued: false,
        }
        vi.spyOn(appointmentsApi, 'get').mockResolvedValue(cancelled)
        vi.spyOn(progressNotesApi, 'get').mockResolvedValue({ ...NOTE, appointmentId: APPOINTMENT_ID })
      })

      it('AC-6 · opens with it, and the date of the note', async () => {
        // Act
        await openForm()

        // Assert
        expect(screen.getByLabelText('Atendimento')).toHaveTextContent('08/12/2026, 14:00 · Atendimento')
        expect(screen.getByLabelText('Data')).toHaveValue('09/12/2026')
      })

      it('AC-6 · keeps it in the correction', async () => {
        // Arrange
        const { user } = await openForm()
        type('Evolução', 'Brincou com os carrinhos.')

        // Act
        await user.click(save())

        // Assert
        await waitFor(() => expect(progressNotesApi.correct).toHaveBeenCalled())
        expect(vi.mocked(progressNotesApi.correct).mock.calls[0][2]).toMatchObject({ appointmentId: APPOINTMENT_ID, date: '2026-12-09' })
      })
    })

    it('AC-9 · a note corrected in another tab keeps what was typed', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'correct').mockRejectedValue(refused(409, PROGRESS_NOTE_MESSAGES.outdated))
      const { user } = await openForm()
      type('Evolução', 'Brincou com os carrinhos.')

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(PROGRESS_NOTE_MESSAGES.outdated)).toBeInTheDocument()
      expect(screen.getByLabelText('Evolução')).toHaveValue('Brincou com os carrinhos.')
    })

    it.each([
      ['Cancelar', 'Evolução', 'Outro texto'],
      ['Voltar para as evoluções', 'Horário', '15:00'],
    ])('AC-10 · "%s" asks when %s was changed', async (link, field, value) => {
      // Arrange
      const { user } = await openForm()
      type(field, value)

      // Act
      await user.click(screen.getByRole('link', { name: link }))

      // Assert
      const dialog = screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })
      expect(dialog).toHaveAccessibleDescription('O texto digitado será perdido.')
      expect(path()).toBe('/patients/p2/notes/n9/edit')
    })

    it('AC-10 · "Cancelar" without a change goes back to the notes', async () => {
      // Arrange
      const { user } = await openForm()

      // Act
      await user.click(screen.getByRole('link', { name: 'Cancelar' }))

      // Assert
      await waitFor(() => expect(path()).toBe('/patients/p2/notes'))
      expect(progressNotesApi.correct).not.toHaveBeenCalled()
    })

    it('AC-10 · "Cancelar" is disabled while it is being sent', async () => {
      // Arrange
      let finish: (saved: ProgressNote) => void = () => {}
      vi.spyOn(progressNotesApi, 'correct').mockReturnValue(new Promise((resolve) => (finish = resolve)))
      const { user } = await openForm()
      type('Evolução', 'Outro texto')

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByRole('button', { name: 'Cancelar' })).toBeDisabled()
      expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
      await act(async () => finish(CORRECTED))
    })

    it('AC-9 · what another save changed in the note does not take away what is typed', async () => {
      // Arrange
      const { queryClient } = await openForm()
      type('Evolução', 'Outro texto')
      vi.mocked(progressNotesApi.get).mockResolvedValue({ ...CORRECTED, appointmentId: APPOINTMENT_ID })
      vi.spyOn(appointmentsApi, 'get').mockReturnValue(new Promise(() => {}))

      // Act
      // As a late answer to a save of this patient does
      await act(async () => {
        await queryClient.invalidateQueries({ queryKey: progressNoteKeys.patient('p2') })
        await vi.advanceTimersByTimeAsync(1000)
      })

      // Assert
      expect(screen.getByLabelText('Evolução')).toHaveValue('Outro texto')
    })

    it('AC-14 · without a connection, the save fails at once instead of waiting to be sent later', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'correct').mockRejectedValue(OFFLINE)
      const { user } = await openForm()
      type('Evolução', 'Outro texto')
      onlineManager.setOnline(false)

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Evolução')).toBeEnabled()
    })

    it.each(FAILURES)('AC-14 · %s keeps what was typed', async (_, failure) => {
      // Arrange
      vi.spyOn(progressNotesApi, 'correct').mockRejectedValue(failure)
      const { user } = await openForm()
      type('Evolução', 'Brincou com os carrinhos.')

      // Act
      await user.click(save())

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Evolução')).toHaveValue('Brincou com os carrinhos.')
    })
  })

  describe('history', () => {
    it('AC-3 · "Ver histórico" shows every version, the newest first', async () => {
      // Arrange
      vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList([CORRECTED]))
      const { user } = open('/patients/p2/notes')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Ver histórico' }))

      // Assert
      const items = await screen.findAllByRole('article')
      expect(items.map((item) => within(item).getByRole('heading').textContent)).toEqual(['Versão 3 (atual)', 'Versão 2', 'Versão 1'])
      expect(within(items[2]).getByText('Salva em 15/12/2026 às 22:30')).toBeInTheDocument()
      expect(within(items[2]).getByText('Sessão de 08/12/2026, 10:00')).toBeInTheDocument()
      expect(within(items[0]).getByText(/Terceira/).textContent).toBe('Terceira.\n\nCom linhas.')
      expect(path()).toBe('/patients/p2/notes/n9/history')
    })

    it('AC-14 · the history that does not load can be tried again', async () => {
      // Arrange
      // Twice: a failure of the network is tried again once by itself
      vi.mocked(progressNotesApi.versions).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = open('/patients/p2/notes/n9/history')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByRole('heading', { name: 'Versão 3 (atual)' })).toBeInTheDocument()
    })
  })

  it('AC-14 · without a connection, the history says it did not load', async () => {
    // Arrange
    vi.mocked(progressNotesApi.versions).mockRejectedValue(OFFLINE)
    onlineManager.setOnline(false)

    // Act
    open('/patients/p2/notes/n9/history')

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })).toBeInTheDocument()
  })

  it.each(['edit', 'history'])('AC-13 · %s of a note that does not exist says so, with the way to the notes', async (page) => {
    // Arrange
    const notFound = refused(404, PROGRESS_NOTE_MESSAGES.notFound)
    vi.spyOn(progressNotesApi, 'get').mockRejectedValue(notFound)
    vi.spyOn(progressNotesApi, 'versions').mockRejectedValue(notFound)

    // Act
    open(`/patients/p2/notes/outra/${page}`)

    // Assert
    expect(await screen.findByText('Evolução não encontrada.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver evoluções' })).toHaveAttribute('href', '/patients/p2/notes')
  })
})
