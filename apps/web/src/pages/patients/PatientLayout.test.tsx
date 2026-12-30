import { ANAMNESIS_MESSAGES, AUTH_MESSAGES, PATIENT_MESSAGES, PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, ApiRequestError, billingApi, patientsApi, progressNotesApi } from '@/lib/api'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { incomplete, NOT_STARTED, progressNoteList } from '@/pages/records/fixtures'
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

  it('AC-2, SPEC-022 AC-25 · shows each guardian with name, relationship and phone', async () => {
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

  it('AC-3 · shows the social name at the top and the full name under "Nome civil"', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)

    // Act
    open('/patients/p1/registration')

    // Assert
    expect(await screen.findByRole('heading', { name: 'Mari' })).toBeInTheDocument()
    expect(screen.getByText('Nome civil').nextElementSibling).toHaveTextContent('Maria Oliveira')
  })

  it.each([
    // 22:30 of the day before in Brasília
    ['2026-03-10T01:30:00.000Z', 'Aceitou em 09/03/2026'],
    [null, 'Não aceitou'],
  ])('SPEC-031 AC-2 · shows if the reminders were accepted (%s)', async (remindersAcceptedAt, text) => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...adult, remindersAcceptedAt })

    // Act
    open('/patients/p1/registration')

    // Assert
    expect((await screen.findByText('Lembretes por e-mail')).nextElementSibling).toHaveTextContent(text)
  })

  it('AC-7, SPEC-022 AC-25 · asks to confirm, naming the patient', async () => {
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

  it('AC-9, SPEC-022 AC-25 · reactivates an inactive patient at once', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, active: false })
    const setActive = vi.spyOn(patientsApi, 'setActive').mockResolvedValue(child)
    const { user } = open('/patients/p2/registration')

    // Act
    await user.click(await screen.findByRole('button', { name: 'Reativar' }))

    // Assert
    expect(setActive).toHaveBeenCalledWith('p2', true)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await findToast(PATIENT_MESSAGES.reactivated)).toBeInTheDocument()
    expect(screen.queryByText('Inativo')).not.toBeInTheDocument()
  })

  it.each(['', '/anamnesis', '/notes', '/finances', '/registration'])('AC-14, SPEC-022 AC-29 · at "%s", says the patient was not found, with the way back', async (path) => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockRejectedValue(
      new ApiRequestError(404, PATIENT_MESSAGES.notFound, { message: PATIENT_MESSAGES.notFound }),
    )

    // Act
    open(`/patients/outro${path}`)

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.notFound)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para pacientes' })).toHaveAttribute('href', '/patients')
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Partes da ficha' })).not.toBeInTheDocument()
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

    it('AC-15 · an inactive patient cannot be scheduled', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, active: false })

      // Act
      open()

      // Assert
      expect(await screen.findByRole('link', { name: 'Escrever evolução' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Agendar' })).not.toBeInTheDocument()
    })

    it('AC-32 · a link from a tab to another leaves the focus on the open tab', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.mocked(billingApi.summary).mockResolvedValue({ ...NO_TOTALS, due: '360.00', counts: { received: 0, due: 2, upcoming: 0 } })
      const { user } = open()

      // Act
      await user.click(await screen.findByRole('link', { name: 'Registrar pagamento' }))

      // Assert
      await waitFor(() => expect(screen.getByRole('link', { name: 'Financeiro' })).toHaveFocus())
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

    it.each([
      [NOT_STARTED, 'Não iniciada.', 'Preencher anamnese', '/patients/p2/anamnesis?model=choose'],
      [incomplete(), 'Incompleta.', 'Continuar anamnese', '/patients/p2/anamnesis?section=1'],
    ])('AC-20 · the tab of an anamnesis not finished says so, with the way to fill it in (%#)', async (anamnesis, status, action, href) => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.mocked(anamnesesApi.get).mockResolvedValue(anamnesis)

      // Act
      open('/patients/p2/anamnesis')

      // Assert
      expect(await screen.findByText(status)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: action })).toHaveAttribute('href', href)
      expect(screen.queryByRole('button', { name: 'Imprimir' })).not.toBeInTheDocument()
    })

    it.each(['', '/notes', '/finances', '/registration'])('AC-31 · at "%s", the title of the document does not have the name of the patient', async (path) => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)

      // Act
      open(`/patients/p2${path}`)

      // Assert
      expect(await screen.findByRole('heading', { level: 1, name: 'Lucas Lima' })).toBeInTheDocument()
      expect(document.title).not.toContain('Lucas')
    })

    it('AC-31 · the title of the document in the anamnesis, which is printed, is "Anamnese"', async () => {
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

    it('AC-28 · while its parts load, says so, without a zero nor that there is nothing', async () => {
      // Arrange
      const never = new Promise<never>(() => {})
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.mocked(billingApi.summary).mockReturnValue(never)
      vi.mocked(anamnesesApi.get).mockReturnValue(never)
      vi.mocked(progressNotesApi.list).mockReturnValue(never)

      // Act
      open()

      // Assert
      await screen.findByRole('region', { name: 'Pendente de pagamento' })
      expect(screen.getAllByText('Carregando...')).toHaveLength(3)
      expect(screen.queryByText(/R\$ 0,00|Nenhuma evolução|Não iniciada/)).not.toBeInTheDocument()
    })

    it('AC-28 · trying again gives the focus to the title of the part', async () => {
      // Arrange
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.mocked(billingApi.summary).mockRejectedValue(FAILURE)
      const { user } = open()
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })

      // Act
      await user.click(retry)

      // Assert
      expect(screen.getByRole('heading', { name: 'Pendente de pagamento' })).toHaveFocus()
    })

    it('AC-29 · for another member of the account, says who can see the clinical record, and the rest stays', async () => {
      // Arrange
      const refusal = (message: string) => new ApiRequestError(403, message, { message })
      vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
      vi.mocked(anamnesesApi.get).mockRejectedValue(refusal(ANAMNESIS_MESSAGES.notYours))
      vi.mocked(progressNotesApi.list).mockRejectedValue(refusal(PROGRESS_NOTE_MESSAGES.notYours))

      // Act
      open()

      // Assert
      expect(await screen.findByText(ANAMNESIS_MESSAGES.notYours)).toBeInTheDocument()
      expect(await screen.findByText(PROGRESS_NOTE_MESSAGES.notYours)).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Ver todas as evoluções' })).not.toBeInTheDocument()
      expect(screen.getByText('Nenhum atendimento marcado.')).toBeInTheDocument()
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
