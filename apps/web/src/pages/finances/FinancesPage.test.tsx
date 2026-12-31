import { AUTH_MESSAGES, BILLING_MESSAGES } from '@favo/shared'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { billingKeys } from '@/hooks/queryKeys'
import { ApiRequestError, appointmentsApi, billingApi, patientsApi } from '@/lib/api'
import { fiscalDataApi } from '@/lib/receipts-api'
import { AppointmentPage } from '@/pages/schedule/AppointmentPage'
import { appointment, PATIENTS, PEDRO_ID } from '@/pages/schedule/fixtures'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
import { FinancesPage } from './FinancesPage'
import { billed, billingList, DECEMBER, NO_TOTALS } from './fixtures'
import { choose } from '@/test/choose'

function renderFinances(entry = '/finances') {
  return renderAt(entry, '/finances', <FinancesPage />)
}

function total(label: string) {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling
}

/** The appointments, on a phone. */
async function cards() {
  return within(await screen.findByRole('list', { name: 'Atendimentos do período' })).getAllByRole('listitem')
}

function BrowserBack() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>Voltar do navegador</button>
}

const FAILURES = [
  ['a network failure', new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })],
  ['a 500', new ApiRequestError(500, 'Internal', { message: 'Internal' })],
] as const

// SPEC-008 · See what was received and what is owed
describe('FinancesPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(fiscalDataApi, 'get').mockResolvedValue({ taxRegime: null, cpf: null })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(billingApi, 'summary').mockResolvedValue(DECEMBER)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList([billed('2026-12-10T17:00:00.000Z')]))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('AC-1 · shows the totals of the month, each with its appointments', async () => {
    // Act
    renderFinances('/finances?month=2026-12')

    // Assert
    expect(await screen.findByText('2 atendimentos')).toBeInTheDocument()
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
    expect(total('Pendente')).toHaveTextContent('R$ 200,00')
    expect(total('A realizar')).toHaveTextContent('R$ 200,00')
    expect(billingApi.summary).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-31', patientId: null })
  })

  it.each(['/finances', '/finances?month=2026-13', '/finances?from=2026-12-01&to=x'])('AC-2 · %s shows the current month', async (entry) => {
    // Act
    renderFinances(entry)

    // Assert
    expect(await screen.findByRole('heading', { name: 'Dezembro' })).toBeInTheDocument()
  })

  it.each([
    ['Mês anterior', '2026-11', 'Novembro'],
    ['Próximo mês', '2027-01', 'Janeiro de 2027'],
  ])('AC-2 · "%s" changes the month and the URL', async (button, month, name) => {
    // Arrange
    const { user } = renderFinances()

    // Act
    await user.click(screen.getByRole('button', { name: button }))

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent(`/finances?month=${month}`)
    expect(screen.getByRole('heading', { name })).toBeInTheDocument()
  })

  it('AC-6 · in Lisbon, after midnight there, it is still December and the session shows the time of Brasília', async () => {
    // Arrange
    vi.stubEnv('TZ', 'Europe/Lisbon')
    vi.setSystemTime(new Date('2027-01-01T01:00:00Z'))
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList([billed('2027-01-01T01:00:00.000Z')]))

    // Act
    renderFinances()

    // Assert
    expect(await screen.findByRole('link', { name: /31\/12\/2026 às 22:00/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Dezembro' })).toBeInTheDocument()
  })

  it.each([
    [1, '1 atendimento sem valor informado.'],
    [2, '2 atendimentos sem valor informado.'],
  ])('AC-7 · says that %i have no fee', async (withoutFee, message) => {
    // Arrange
    vi.spyOn(billingApi, 'summary').mockResolvedValue({ ...DECEMBER, withoutFee })

    // Act
    renderFinances()

    // Assert
    expect(await screen.findByText(message)).toBeInTheDocument()
  })

  it('AC-7 · says nothing about the fee when every appointment has one', async () => {
    // Act
    renderFinances()

    // Assert
    expect(await screen.findByText('2 atendimentos')).toBeInTheDocument()
    expect(screen.queryByText(/sem valor informado/)).not.toBeInTheDocument()
  })

  it('AC-7 · an appointment without a fee or without charge has no situation label', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockResolvedValue(
      billingList([
        billed('2026-12-10T17:00:00.000Z', { fee: null, situation: null }),
        billed('2026-12-11T17:00:00.000Z', { fee: '0.00', situation: null }),
      ]),
    )

    // Act
    renderFinances()

    // Assert
    const [withoutFee, withoutCharge] = await cards()
    expect(withoutFee).toHaveTextContent(/—Valor não informado$/)
    expect(withoutCharge).toHaveTextContent(/—Sem cobrança$/)
  })

  it('AC-8 · lists each appointment with date, time, patient, amount and situation, leading to its page', async () => {
    // Arrange
    wideScreen()
    vi.spyOn(billingApi, 'list').mockResolvedValue(
      billingList([
        billed('2026-12-10T17:00:00.000Z', { id: 'a1', fee: '1234.50', situation: 'paid' }),
        billed('2026-12-11T17:00:00.000Z', { situation: 'due' }),
        billed('2026-12-20T17:00:00.000Z', { situation: 'upcoming' }),
        billed('2026-12-21T17:00:00.000Z', { situation: 'cancelled' }),
      ]),
    )

    // Act
    renderFinances()

    // Assert
    const table = within(await screen.findByRole('table', { name: 'Atendimentos do período' }))
    const rows = table.getAllByRole('row').slice(1).map((row) => row.textContent)
    expect(rows[0]).toBe('10/12/2026 14:00Maria OliveiraPagoR$ 1.234,50')
    expect(rows.map((text) => /Pago|Pendente|A realizar|Cancelado/.exec(text!)?.[0])).toEqual(['Pago', 'Pendente', 'A realizar', 'Cancelado'])
    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/schedule/a1')
  })

  it('#85 · the list has a title for each column', async () => {
    // Arrange
    wideScreen()

    // Act
    renderFinances()

    // Assert
    expect((await screen.findAllByRole('columnheader')).map((title) => title.textContent)).toEqual(['Data e horário', 'Paciente', 'Situação', 'Valor'])
  })

  it('AC-9 · a situation filters the list and leaves the totals as they are', async () => {
    // Arrange
    const { user } = renderFinances()
    await screen.findByText('2 atendimentos')

    // Act
    await choose(user, 'Situação', 'Pendente')

    // Assert
    await waitFor(() => expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ situation: 'due', page: 1 })))
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
    expect(vi.mocked(billingApi.summary).mock.calls.every(([filters]) => !('situation' in filters))).toBe(true)
  })

  it('AC-9 · "Todas" removes the filter', async () => {
    // Arrange
    const { user } = renderFinances('/finances?month=2026-12&situation=due')

    // Act
    await choose(user, 'Situação', 'Todas')

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances\?month=2026-12$/)
    await waitFor(() => expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ situation: undefined })))
  })

  it('#147 · without an appointment in the situation, offers to show all of them and moves the focus to the filter', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ situation }) =>
      billingList(situation ? [] : [billed('2026-12-10T17:00:00.000Z')]),
    )
    const { user } = renderFinances('/finances?month=2026-12&situation=paid')
    await screen.findByText(BILLING_MESSAGES.emptySituation)

    // Act
    await user.click(screen.getByRole('button', { name: 'Mostrar todas as situações' }))

    // Assert
    expect(await cards()).toHaveLength(1)
    expect(screen.getByLabelText('Situação')).toHaveFocus()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances\?month=2026-12$/)
  })

  it('filters the totals and the list by the patient', async () => {
    // Arrange
    const { user } = renderFinances()

    // Act
    await choose(user, 'Filtrar por paciente', 'Pedro Reis')

    // Assert
    await waitFor(() => expect(billingApi.summary).toHaveBeenLastCalledWith(expect.objectContaining({ patientId: PEDRO_ID })))
    expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ patientId: PEDRO_ID }))
  })

  it('never shows the totals of one patient as of all when the patients do not load', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockRejectedValue(FAILURES[0][1])
    vi.spyOn(patientsApi, 'get').mockRejectedValue(FAILURES[0][1])

    // Act
    renderFinances(`/finances?patientId=${PEDRO_ID}`)

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByLabelText('Filtrar por paciente')).toHaveTextContent('Paciente selecionado')
  })

  it('AC-10 · a custom period is applied to the totals and the list', async () => {
    // Arrange
    const { user } = renderFinances()
    await user.click(screen.getByRole('button', { name: 'Período personalizado' }))
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '01/12/2026' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '15/12/2026' } })

    // Act
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent('/finances?from=2026-12-01&to=2026-12-15')
    expect(screen.getByRole('heading', { name: '01/12/2026 a 15/12/2026' })).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Período personalizado' })).toHaveFocus())
    const period = expect.objectContaining({ from: '2026-12-01', to: '2026-12-15' })
    await waitFor(() => expect(billingApi.summary).toHaveBeenLastCalledWith(period))
    expect(billingApi.list).toHaveBeenLastCalledWith(period)
  })

  it('AC-18 · a period that ends before it starts is refused and not applied', async () => {
    // Arrange
    const { user } = renderFinances()
    await user.click(screen.getByRole('button', { name: 'Período personalizado' }))
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '15/12/2026' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '01/12/2026' } })

    // Act
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))

    // Assert
    expect(screen.getByLabelText('Até')).toHaveAccessibleDescription(BILLING_MESSAGES.period)
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances$/)
  })

  it.each(['15/1', '31/02/2026'])('AC-18 · %s is refused as a date that is not valid, not as a long period', async (typed) => {
    // Arrange
    const { user } = renderFinances('/finances?from=2026-12-01&to=2026-12-15')
    await user.click(screen.getByRole('button', { name: 'Período personalizado' }))
    await user.clear(screen.getByLabelText('Até'))
    await user.type(screen.getByLabelText('Até'), typed)

    // Act
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))

    // Assert
    expect(screen.getByLabelText('Até')).toHaveAccessibleDescription('Informe uma data válida.')
    expect(screen.getByTestId('path')).toHaveTextContent('/finances?from=2026-12-01&to=2026-12-15')
  })

  it('AC-11 · "Próxima" shows the next 10', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ page }) =>
      billingList([billed('2026-12-10T17:00:00.000Z')], { total: 11, page }),
    )
    const { user } = renderFinances()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Próxima página' }))

    // Assert
    expect(await screen.findByText('2 de 2')).toBeInTheDocument()
    expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, size: 10 }))
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeDisabled()
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
    expect(vi.mocked(billingApi.summary).mock.calls.every(([filters]) => !('page' in filters))).toBe(true)
  })

  it('AC-11 · a page that no longer exists gives place to the last one', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ page }) =>
      billingList(page > 1 ? [] : [billed('2026-12-10T17:00:00.000Z')], { total: 10, page }),
    )

    // Act
    renderFinances('/finances?month=2026-12&page=3')

    // Assert
    expect((await cards())[0]).toHaveTextContent('Maria Oliveira')
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances\?month=2026-12$/)
  })

  it('AC-12 · a period without appointments shows zeros and says so', async () => {
    // Arrange
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())

    // Act
    renderFinances()

    // Assert
    expect(await screen.findByText(BILLING_MESSAGES.empty)).toBeInTheDocument()
    expect(screen.getAllByText('0 atendimentos')).toHaveLength(3)
    expect(screen.getAllByText('R$ 0,00')).toHaveLength(3)
  })

  it('AC-17 · an appointment paid in its page is already paid when going back', async () => {
    // Arrange
    const unpaid = { ...appointment('2026-12-10T17:00:00.000Z', { id: 'a1', fee: '200.00' }), notes: null, revision: 1, progressNoteId: null, receiptIssued: false, followingReceiptsIssued: 0 }
    const paid = { ...unpaid, paymentStatus: 'paid' as const, paidOn: '2026-12-16' }
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue(unpaid)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList([billed(unpaid.start, { id: 'a1' })]))
    vi.spyOn(appointmentsApi, 'pay').mockImplementation(async () => {
      vi.mocked(billingApi.summary).mockResolvedValue({ ...DECEMBER, received: '530.50', due: '0.00' })
      vi.mocked(billingApi.list).mockResolvedValue(billingList([billed(unpaid.start, { id: 'a1', situation: 'paid' })]))
      return paid
    })
    const { user, queryClient } = renderAt(
      '/finances',
      '*',
      <Routes>
        <Route path="finances" element={<FinancesPage />} />
        <Route path="schedule/:id" element={<><AppointmentPage /><BrowserBack /></>} />
      </Routes>,
    )
    // As in main.tsx: within a minute only what was invalidated loads again
    queryClient.setDefaultOptions({ queries: { staleTime: 60_000, retry: false } })
    await user.click(await screen.findByRole('link', { name: /10\/12\/2026/ }))
    await user.click(await screen.findByRole('button', { name: 'Marcar como pago' }))
    await user.click(screen.getByRole('button', { name: 'Salvar pagamento' }))
    await screen.findByRole('button', { name: 'Desfazer pagamento' })

    // Act
    await user.click(screen.getByRole('button', { name: 'Voltar do navegador' }))

    // Assert
    expect((await cards())[0]).toHaveTextContent(/Pago/)
    expect(total('Recebido')).toHaveTextContent('R$ 530,50')
  })

  it.each(FAILURES)('AC-21 · after %s there is the error and no total', async (_, failure) => {
    // Arrange
    vi.spyOn(billingApi, 'summary').mockRejectedValue(failure)
    vi.spyOn(billingApi, 'list').mockRejectedValue(failure)

    // Act
    renderFinances()

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(screen.queryByText(/R\$/)).not.toBeInTheDocument()
  })

  it('#147 · a failure of the list alone is shown in it, and the totals stay', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockRejectedValue(FAILURES[0][1])

    // Act
    renderFinances()

    // Assert
    const list = within(await screen.findByRole('region', { name: 'Itens da lista' }))
    expect(await list.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
  })

  it('#147 · the filter of the list stays, with the focus, while another situation loads after the patients failed', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockRejectedValue(FAILURES[0][1])
    vi.spyOn(billingApi, 'list').mockImplementation(({ situation }) =>
      situation ? new Promise(() => {}) : Promise.resolve(billingList([billed('2026-12-10T17:00:00.000Z')])),
    )
    const { user } = renderFinances()
    await screen.findByRole('alert')
    await cards()

    // Act
    await choose(user, 'Situação', 'Pendente')

    // Assert
    expect(await screen.findByText('Carregando...')).toBeInTheDocument()
    expect(screen.getByLabelText('Situação')).toHaveFocus()
    expect(screen.getByLabelText('Situação')).toHaveTextContent('Pendente')
  })

  it('#147 · with the patients and the list failed, a single notice tries both again', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockRejectedValueOnce(FAILURES[0][1])
    vi.spyOn(billingApi, 'list').mockRejectedValueOnce(FAILURES[0][1])
    const { user } = renderFinances()
    await waitFor(() => expect(screen.queryByText('Carregando...')).not.toBeInTheDocument())

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    // Assert
    expect(await cards()).toHaveLength(1)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByLabelText('Filtrar por paciente'))
    expect(await screen.findByRole('option', { name: 'Pedro Reis' })).toBeInTheDocument()
  })

  it('#147 · the link of a row says whose session it is', async () => {
    // Act
    renderFinances()

    // Assert
    expect(await screen.findByRole('link', { name: 'Maria Oliveira, 10/12/2026 às 14:00' })).toBeInTheDocument()
  })

  it('#64 · totals already read stay on the screen when reading them again fails', async () => {
    // Arrange
    const { queryClient } = renderFinances()
    await screen.findByText('2 atendimentos')
    vi.mocked(billingApi.summary).mockRejectedValue(FAILURES[0][1])
    vi.mocked(billingApi.list).mockRejectedValue(FAILURES[0][1])

    // Act
    await act(() => queryClient.invalidateQueries({ queryKey: billingKeys.all }))

    // Assert
    expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
    expect(screen.getByRole('link', { name: /10\/12/ })).toBeInTheDocument()
  })

  it('AC-21 · "Tentar novamente" loads again', async () => {
    // Arrange
    vi.spyOn(billingApi, 'summary').mockRejectedValueOnce(FAILURES[0][1])
    const { user } = renderFinances()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }))

    // Assert
    expect(await screen.findByText('2 atendimentos')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  // SPEC-023 · The new finances
  it.each([
    ['on the computer, always with the year', true, '2026-12', 'Dezembro de 2026'],
    ['on the phone, without the current year', false, '2026-12', 'Dezembro'],
    ['on the phone, with another year', false, '2027-01', 'Janeiro de 2027'],
  ])('SPEC-023, AC-22 · the title is the month, %s', (_, wide, month, title) => {
    // Arrange
    if (wide) wideScreen()

    // Act
    renderFinances(`/finances?month=${month}`)

    // Assert
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(new RegExp(`^${title}$`))
  })

  it('SPEC-023, AC-23 · the dialog starts from the period shown, and "Voltar" changes nothing', async () => {
    // Arrange
    const { user } = renderFinances('/finances?month=2026-12')
    await user.click(screen.getByRole('button', { name: 'Período personalizado' }))
    const shown = [screen.getByLabelText('De'), screen.getByLabelText('Até')].map((field) => (field as HTMLInputElement).value)

    // Act
    await user.click(screen.getByRole('button', { name: 'Voltar' }))

    // Assert
    expect(shown).toEqual(['01/12/2026', '31/12/2026'])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances\?month=2026-12$/)
  })

  it('SPEC-023, AC-23 · from a period, the arrow goes to the month after its first day', async () => {
    // Arrange
    const { user } = renderFinances('/finances?from=2026-11-20&to=2026-12-15')

    // Act
    await user.click(screen.getByRole('button', { name: 'Próximo mês' }))

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances\?month=2026-12$/)
  })

  it('SPEC-023, AC-24 · each total says how many appointments it adds up', async () => {
    // Act
    renderFinances()

    // Assert
    await screen.findByText('2 atendimentos')
    expect(['Recebido', 'Pendente', 'A realizar'].map((label) => screen.getByText(label, { selector: 'dt' }).parentElement?.textContent)).toEqual([
      'RecebidoR$ 330,502 atendimentos',
      'PendenteR$ 200,001 atendimento',
      'A realizarR$ 200,001 atendimento',
    ])
  })

  it('SPEC-023, AC-25 · asks for the most recent first and says how many there are', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList([billed('2026-12-31T13:00:00.000Z')], { total: 35 }))

    // Act
    renderFinances()

    // Assert
    expect(await screen.findByRole('heading', { name: '35 atendimentos no período' })).toBeInTheDocument()
    expect(billingApi.list).toHaveBeenCalledWith(expect.objectContaining({ order: 'newest' }))
    expect((await cards())[0]).toHaveTextContent('Maria Oliveira31/12 às 10:00PendenteR$ 200,00')
  })
})
