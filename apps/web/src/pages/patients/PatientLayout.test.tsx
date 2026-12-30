import { AUTH_MESSAGES, PATIENT_MESSAGES } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, ApiRequestError, billingApi, patientsApi, progressNotesApi } from '@/lib/api'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { NOT_STARTED, progressNoteList } from '@/pages/records/fixtures'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { adult, child } from './fixtures'
import { PatientRoutes } from './PatientRoutes'

function open(entry = '/patients/p2') {
  return renderAt(entry, '*', <PatientRoutes />)
}

describe('page of the patient', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('AC-2 · shows each guardian with name, relationship and phone', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

    // Act
    open('/patients/p2/registration')

    // Assert
    const guardians = (await screen.findByText('Responsáveis')).parentElement!
    expect(within(guardians).getAllByRole('definition').map((guardian) => guardian.textContent)).toEqual([
      'Paula Lima · Mãe · (11) 3456-7890',
      'Carlos Lima · Pai · (21) 98765-4321 · carlos@exemplo.com',
    ])
  })

  it('AC-3 · shows the social name at the top and the full name in "Cadastro"', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)

    // Act
    open('/patients/p1/registration')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Mari' })).toBeInTheDocument()
    expect(screen.getByText('Nome completo').nextElementSibling).toHaveTextContent('Maria Oliveira')
  })

  it('AC-7 · asks to confirm, naming the patient', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    const setActive = vi.spyOn(patientsApi, 'setActive')
    const { user } = open('/patients/p2/registration')

    // Act
    await user.click(await screen.findByRole('button', { name: 'Marcar como inativo' }))

    // Assert
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(PATIENT_MESSAGES.confirmDeactivate('Lucas Lima'))
    expect(within(dialog).getAllByRole('button').map((button) => button.textContent)).toEqual(['Marcar como inativo', 'Voltar'])
    expect(setActive).not.toHaveBeenCalled()
  })

  it('AC-7 · marks the patient as inactive after the confirmation', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    const setActive = vi.spyOn(patientsApi, 'setActive').mockResolvedValue({ ...child, active: false })
    const { user } = open('/patients/p2/registration')
    await user.click(await screen.findByRole('button', { name: 'Marcar como inativo' }))

    // Act
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Marcar como inativo' }))

    // Assert
    expect(setActive).toHaveBeenCalledWith('p2', false)
    expect(await findToast(PATIENT_MESSAGES.deactivated)).toBeInTheDocument()
    expect(screen.getByText('Inativo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reativar' })).toBeInTheDocument()
  })

  it('AC-9 · reactivates an inactive patient', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, active: false })
    const setActive = vi.spyOn(patientsApi, 'setActive').mockResolvedValue(child)
    const { user } = open('/patients/p2/registration')

    // Act
    await user.click(await screen.findByRole('button', { name: 'Reativar' }))

    // Assert
    expect(setActive).toHaveBeenCalledWith('p2', true)
    expect(await findToast(PATIENT_MESSAGES.reactivated)).toBeInTheDocument()
    expect(screen.queryByText('Inativo')).not.toBeInTheDocument()
  })

  it('AC-14 · says the patient was not found, with the way back', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockRejectedValue(
      new ApiRequestError(404, PATIENT_MESSAGES.notFound, { message: PATIENT_MESSAGES.notFound }),
    )

    // Act
    open('/patients/outro')

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.notFound)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para pacientes' })).toHaveAttribute('href', '/patients')
  })

  describe('SPEC-022 · the top and the tabs', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
    })

    const SEEN = { ...adult, firstAppointmentAt: '2026-03-09T13:00:00.000Z' }

    it('AC-15 · says who the patient is, since when, and what can be done', async () => {
      // Arrange
      wideScreen()
      vi.spyOn(patientsApi, 'get').mockResolvedValue(SEEN)

      // Act
      open('/patients/p1')

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'Mari' })).toBeInTheDocument()
      expect(screen.getByText('35 anos. (11) 91234-5678. Em atendimento desde março de 2026.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Pacientes' })).toHaveAttribute('href', '/patients')
      expect(screen.getByRole('link', { name: 'Agendar' })).toHaveAttribute('href', '/schedule/new?patientId=p1')
      expect(screen.getByRole('link', { name: 'Escrever evolução' })).toHaveAttribute('href', '/patients/p1/notes/new')
    })

    it.each([
      [child, '9 anos.'],
      [{ ...SEEN, active: false }, '35 anos. (11) 91234-5678.'],
    ])('AC-15 · leaves out what is not known or no longer true (%#)', async (patient, summary) => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(patient)

      // Act
      open('/patients/p1')

      // Assert
      expect(await screen.findByText(summary)).toBeInTheDocument()
    })

    it.each([
      ['', 'Visão geral'],
      ['/anamnesis', 'Anamnese'],
      ['/notes', 'Evoluções'],
      ['/finances', 'Financeiro'],
      ['/registration', 'Cadastro'],
    ])('AC-32 · at "%s" the open tab is "%s"', async (path, name) => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

      // Act
      open(`/patients/p2${path}`)

      // Assert
      const tabs = within(await screen.findByRole('navigation', { name: 'Partes da ficha' })).getAllByRole('link')
      expect(tabs.map((tab) => tab.textContent)).toEqual(['Visão geral', 'Anamnese', 'Evoluções', 'Financeiro', 'Cadastro'])
      expect(tabs.filter((tab) => tab.getAttribute('aria-current') === 'page').map((tab) => tab.textContent)).toEqual([name])
    })

    it.each(['?model=choose', '?model=adult', '?section=1'])('AC-20 · the anamnesis at "%s" has neither the top nor the tabs', async (query) => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

      // Act
      open(`/patients/p2/anamnesis${query}`)

      // Assert
      expect(await screen.findByRole('link', { name: 'Lucas Lima' })).toBeInTheDocument()
      expect(screen.queryByRole('navigation', { name: 'Partes da ficha' })).not.toBeInTheDocument()
    })

    it('AC-31 · the title of the document never has the name of the patient', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

      // Act
      open('/patients/p2/anamnesis')

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'Lucas Lima' })).toBeInTheDocument()
      expect(document.title).toBe('Anamnese')
    })
  })

  describe('SPEC-022 · "Visão geral"', () => {
    const FAILURE = new ApiRequestError(500, 'Internal', { message: 'Internal' })

    it.each([
      ['2027-01-04T12:00:00.000Z', 'Segunda, 4 de janeiro, 09:00'],
      ['2026-12-14T17:00:00.000Z', 'Hoje, 14:00'],
    ])('AC-18 · the next session, at %s, is "%s" and opens it', async (start, text) => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, nextAppointment: { id: 'a7', start } })

      // Act
      open()

      // Assert
      expect(await screen.findByRole('link', { name: text })).toHaveAttribute('href', '/schedule/a7')
    })

    it('AC-18 · without a next session and with nothing owed, says the first and leaves out the second', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

      // Act
      open()

      // Assert
      expect(await screen.findByText('Nenhum atendimento marcado.')).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Pendente de pagamento' })).not.toBeInTheDocument())
    })

    it('AC-18 · says what is owed, with the way to the payments', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.mocked(billingApi.summary).mockResolvedValue({ ...NO_TOTALS, due: '360.00', counts: { received: 0, due: 2, upcoming: 0 } })

      // Act
      open()

      // Assert
      const due = within(await screen.findByRole('region', { name: 'Pendente de pagamento' }))
      expect(await due.findByText('R$ 360,00')).toBeInTheDocument()
      expect(due.getByText('2 atendimentos')).toBeInTheDocument()
      expect(due.getByRole('link', { name: 'Registrar pagamento' })).toHaveAttribute('href', '/patients/p2/finances')
    })

    it('AC-19 · has the first guardian', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

      // Act
      open()

      // Assert
      expect(await screen.findByRole('region', { name: 'Responsável' })).toHaveTextContent('ResponsávelPaula Lima, mãe(11) 3456-7890')
    })

    it('AC-28 · a part that does not load says so, and the others stay', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.mocked(billingApi.summary).mockRejectedValue(FAILURE)

      // Act
      open()

      // Assert
      const due = within(await screen.findByRole('region', { name: 'Pendente de pagamento' }))
      expect(await due.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(due.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(due.queryByText(/R\$/)).not.toBeInTheDocument()
      expect(await screen.findByText('Nenhum atendimento marcado.')).toBeInTheDocument()
    })
  })
})
