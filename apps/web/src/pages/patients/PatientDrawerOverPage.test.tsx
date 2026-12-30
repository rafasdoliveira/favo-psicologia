import { AUTH_MESSAGES, PATIENT_MESSAGES } from '@favo/shared'
import type { Appointment, Patient } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anamnesesApi, ApiRequestError, appointmentsApi, billingApi, homeApi, patientsApi, progressNotesApi } from '@/lib/api'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { NOTHING } from '@/pages/home/fixtures'
import { incomplete, progressNoteList } from '@/pages/records/fixtures'
import { appointment } from '@/pages/schedule/fixtures'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { Dashboard } from '../Dashboard'
import { adultSummary, child, childSummary, page } from './fixtures'

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', name: 'Ana Souza' }, isAdmin: false, isLoading: false, sessionEnded: false }),
}))

const open = (path: string) => renderAt(path, '*', <Dashboard />)
const path = () => screen.getByTestId('path').textContent
const drawer = () => screen.getByRole('dialog')
const findDrawer = (name: string) => screen.findByRole('dialog', { name })
const button = (name: string) => screen.getByRole('button', { name })

/** The drawer over the second page of the list, as "Novo paciente" opens it. */
async function openNew() {
  const view = open('/patients?status=all&page=2')
  await screen.findByText('11 a 20 de 24')
  await view.user.click(screen.getByRole('link', { name: 'Novo paciente' }))
  await findDrawer('Novo paciente')
  return view
}

async function fill(user: UserEvent) {
  await user.type(screen.getByLabelText('Nome completo'), 'Maria Oliveira')
  await user.type(screen.getByLabelText('Data de nascimento'), '20/05/1991')
  await user.type(screen.getByLabelText('Telefone'), '(11) 91234-5678')
}

const WAYS_OUT: [string, (user: UserEvent) => Promise<void>][] = [
  ['"Fechar janela"', (user) => user.click(button('Fechar janela'))],
  ['"Cancelar"', (user) => user.click(button('Cancelar'))],
  ['Esc', (user) => user.keyboard('{Escape}')],
]

// SPEC-022 · the drawer to create and edit a patient, over the page it was opened from
describe('patient drawer over the page', () => {
  beforeEach(() => {
    vi.spyOn(homeApi, 'get').mockResolvedValue(NOTHING)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => page([adultSummary], 24, query.page, query.size))
    vi.spyOn(patientsApi, 'get').mockResolvedValue(child)
    vi.spyOn(patientsApi, 'create').mockResolvedValue({ id: 'p2' })
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete())
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('AC-1 · opens over the list, which stays behind, with the fields and the buttons', async () => {
    // Arrange
    wideScreen()

    // Act
    await openNew()

    // Assert
    expect(path()).toBe('/patients/new')
    expect(within(drawer()).getByRole('button', { name: 'Salvar' })).toBeInTheDocument()
    expect(within(drawer()).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
    expect(within(drawer()).getByRole('button', { name: 'Fechar janela' })).toBeInTheDocument()
    expect(screen.getByText('11 a 20 de 24')).toBeInTheDocument()
  })

  it('AC-2 · takes the whole screen on the phone, and only the fields scroll', async () => {
    // Act
    await openNew()

    // Assert
    expect(drawer()).toHaveClass('fixed', 'inset-0', 'z-50')
    expect(screen.getByLabelText('Nome completo').closest('.overflow-y-auto')).not.toContainElement(button('Salvar'))
  })

  it('AC-3 · starts at the first field and hides the page behind from a screen reader', async () => {
    // Act
    await openNew()

    // Assert
    expect(screen.getByLabelText('Nome completo')).toHaveFocus()
    expect(screen.queryByRole('heading', { name: 'Pacientes' })).not.toBeInTheDocument()
  })

  it('AC-3 · an edition whose data arrives later starts at the first field too', async () => {
    // Arrange
    let answer: (patient: Patient) => void = () => {}
    vi.mocked(patientsApi.get).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    open('/patients/p2/edit')
    await findDrawer('Editar paciente')

    // Act
    answer(child)

    // Assert
    await waitFor(() => expect(screen.getByLabelText('Nome completo')).toHaveFocus())
  })

  it('AC-3 · Tab does not leave the drawer', async () => {
    // Arrange
    const { user } = await openNew()
    button('Cancelar').focus()

    // Act
    await user.tab()

    // Assert
    expect(drawer()).toContainElement(document.activeElement as HTMLElement)
  })

  it.each(WAYS_OUT)('AC-4, AC-6 · with nothing typed, %s closes at once and gives the list and the focus back', async (_, leave) => {
    // Arrange
    const { user } = await openNew()

    // Act
    await leave(user)

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(path()).toBe('/patients?status=all&page=2')
    expect(screen.getByText('11 a 20 de 24')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Novo paciente' })).toHaveFocus()
  })

  it('AC-6 · the page behind is not built again', async () => {
    // Arrange
    const { user } = await openNew()
    const calls = vi.mocked(patientsApi.list).mock.calls.length

    // Act
    await user.click(button('Cancelar'))

    // Assert
    await screen.findByRole('heading', { name: 'Pacientes' })
    expect(patientsApi.list).toHaveBeenCalledTimes(calls)
  })

  it.each(WAYS_OUT)('AC-5 · with something typed, %s asks first', async (_, leave) => {
    // Arrange
    const { user } = await openNew()
    await user.type(screen.getByLabelText('Nome completo'), 'Ma')

    // Act
    await leave(user)

    // Assert
    const question = screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })
    expect(question).toHaveAccessibleDescription('O que você digitou será perdido.')
    expect(within(question).getAllByRole('button').map((item) => item.textContent)).toEqual(['Sair sem salvar', 'Continuar preenchendo'])
    expect(path()).toBe('/patients/new')
  })

  it('AC-5 · "Continuar preenchendo" keeps what was typed and the focus where it was', async () => {
    // Arrange
    const { user } = await openNew()
    await user.type(screen.getByLabelText('Nome completo'), 'Ma')
    await user.keyboard('{Escape}')

    // Act
    await user.click(button('Continuar preenchendo'))

    // Assert
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Ma')
    await waitFor(() => expect(screen.getByLabelText('Nome completo')).toHaveFocus())
  })

  it('AC-5 · "Sair sem salvar" closes the drawer', async () => {
    // Arrange
    const { user } = await openNew()
    await user.type(screen.getByLabelText('Nome completo'), 'Ma')
    await user.keyboard('{Escape}')

    // Act
    await user.click(button('Sair sem salvar'))

    // Assert
    await waitFor(() => expect(path()).toBe('/patients?status=all&page=2'))
  })

  it.each([
    [true, 'Ma'],
    [false, ''],
  ])('AC-5 · closing the tab asks only when something was typed (%s)', async (asks, typed) => {
    // Arrange
    const { user } = await openNew()
    if (typed) await user.type(screen.getByLabelText('Nome completo'), typed)
    const event = new Event('beforeunload', { cancelable: true })

    // Act
    window.dispatchEvent(event)

    // Assert
    expect(event.defaultPrevented).toBe(asks)
  })

  it.each([
    ['/patients/new', '/patients'],
    ['/patients/p2/edit', '/patients/p2/registration'],
  ])('AC-6 · %s opened directly closes to %s, with the focus in its title', async (address, behind) => {
    // Arrange
    const { user } = open(address)
    await screen.findByLabelText('Nome completo')

    // Act
    await user.click(button('Cancelar'))

    // Assert
    await waitFor(() => expect(path()).toBe(behind))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus())
  })

  it.each(WAYS_OUT)('AC-7 · while it is being saved, %s does not close it', async (_, leave) => {
    // Arrange
    vi.mocked(patientsApi.create).mockReturnValue(new Promise(() => {}))
    const { user } = await openNew()
    await fill(user)
    await user.click(button('Salvar'))

    // Act
    await leave(user)

    // Assert
    expect(drawer()).toBeInTheDocument()
    expect(button('Salvando...')).toBeDisabled()
    expect(button('Cancelar')).toBeDisabled()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('AC-8 · a refusal keeps the drawer open, with the focus in the first field with an error', async () => {
    // Arrange
    const fields = { cpf: PATIENT_MESSAGES.cpfTaken }
    vi.mocked(patientsApi.create).mockRejectedValue(new ApiRequestError(409, PATIENT_MESSAGES.cpfTaken, { message: PATIENT_MESSAGES.cpfTaken, fields }))
    const { user } = await openNew()
    await fill(user)
    await user.type(screen.getByLabelText('CPF'), '52998224725')

    // Act
    await user.click(button('Salvar'))

    // Assert
    await waitFor(() => expect(screen.getByLabelText('CPF')).toHaveFocus())
    expect(within(drawer()).getByRole('alert')).toHaveTextContent(AUTH_MESSAGES.invalidData)
    expect(screen.getByLabelText('Nome completo')).toHaveValue('Maria Oliveira')
  })

  it('AC-9 · a new patient opens in "Visão geral"', async () => {
    // Arrange
    const { user } = await openNew()
    await fill(user)

    // Act
    await user.click(button('Salvar'))

    // Assert
    expect(await findToast(PATIENT_MESSAGES.created)).toBeInTheDocument()
    await waitFor(() => expect(path()).toBe('/patients/p2'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each(['/patients/p2/registration', '/patients/p2/anamnesis?section=1'])('AC-9 · an edition from %s ends in "Cadastro"', async (address) => {
    // Arrange
    const renamed = { ...child, name: 'Lucas Lima Souza', displayName: 'Lucas Lima Souza' }
    vi.spyOn(patientsApi, 'update').mockImplementation(async () => {
      vi.mocked(patientsApi.get).mockResolvedValue(renamed)
      return renamed
    })
    const { user } = open(address)
    await user.click(await screen.findByRole('link', { name: /^Editar/ }))
    await user.type(await screen.findByLabelText('Nome completo'), ' Souza')

    // Act
    await user.click(button('Salvar'))

    // Assert
    expect(await findToast(PATIENT_MESSAGES.updated)).toBeInTheDocument()
    await waitFor(() => expect(path()).toBe('/patients/p2/registration'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Lucas Lima Souza' })).toBeInTheDocument()
  })

  describe('AC-30 · coming back to the page of the patient', () => {
    const NEXT = { id: 'a7', start: '2027-01-04T12:00:00.000Z' }
    const session: Appointment = {
      ...appointment(NEXT.start, { id: NEXT.id, patientId: 'p2', patientName: 'Lucas Lima' }),
      notes: null,
      revision: 1,
      progressNoteId: null,
    }

    /** Opened with what is read kept for a minute, as in the app: only what was changed loads again. */
    async function openOverview() {
      vi.mocked(patientsApi.list).mockResolvedValue(page([childSummary]))
      vi.mocked(patientsApi.get).mockResolvedValue({ ...child, nextAppointment: NEXT })
      const view = open('/patients/p2')
      view.queryClient.setDefaultOptions({ queries: { staleTime: 60_000, retry: false } })
      await screen.findByRole('link', { name: 'Segunda, 4 de janeiro, 09:00' })
      return view
    }

    it('shows that the session was cancelled', async () => {
      // Arrange
      vi.spyOn(appointmentsApi, 'get').mockResolvedValue(session)
      vi.spyOn(appointmentsApi, 'cancel').mockImplementation(async () => {
        vi.mocked(patientsApi.get).mockResolvedValue({ ...child, nextAppointment: null })
        return { appointment: { ...session, status: 'cancelled' }, changed: 1 }
      })
      const { user } = await openOverview()
      await user.click(screen.getByRole('link', { name: 'Segunda, 4 de janeiro, 09:00' }))
      await user.click(await screen.findByRole('button', { name: 'Cancelar atendimento' }))
      await user.click(within(screen.getByRole('alertdialog')).getAllByRole('button', { name: /^Cancelar/ })[0])
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await user.click(screen.getAllByRole('link', { name: 'Pacientes' })[0])

      // Act
      await user.click(await screen.findByRole('link', { name: /Lucas Lima/ }))

      // Assert
      expect(await screen.findByText('Nenhum atendimento marcado.')).toBeInTheDocument()
    })
  })
})
