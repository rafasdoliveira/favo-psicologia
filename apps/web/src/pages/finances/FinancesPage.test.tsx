import { AUTH_MESSAGES, BILLING_MESSAGES } from '@favo/shared'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { billingKeys } from '@/hooks/queryKeys'
import { ApiRequestError, appointmentsApi, billingApi, patientsApi } from '@/lib/api'
import { AppointmentPage } from '@/pages/schedule/AppointmentPage'
import { appointment, PATIENTS, PEDRO_ID } from '@/pages/schedule/fixtures'
import { renderAt } from '@/test/render'
import { FinancesPage } from './FinancesPage'
import { billed, billingList, DECEMBER, NO_TOTALS } from './fixtures'

function renderFinances(entry = '/finances') {
  return renderAt(entry, '/finances', <FinancesPage />)
}

function total(label: string) {
  return screen.getByText(label, { selector: 'dt' }).nextElementSibling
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
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(billingApi, 'summary').mockResolvedValue(DECEMBER)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList([billed('2026-12-10T17:00:00.000Z')]))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('AC-1 · shows the totals of the month and the number of appointments', async () => {
    // Act
    renderFinances('/finances?month=2026-12')

    // Assert
    expect(await screen.findByText('4 atendimentos')).toBeInTheDocument()
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
    expect(total('Pendente')).toHaveTextContent('R$ 200,00')
    expect(total('A realizar')).toHaveTextContent('R$ 200,00')
    expect(billingApi.summary).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-31', patientId: null })
  })

  it.each(['/finances', '/finances?month=2026-13', '/finances?from=2026-12-01&to=x'])('AC-2 · %s shows the current month', async (entry) => {
    // Act
    renderFinances(entry)

    // Assert
    expect(await screen.findByRole('heading', { name: 'dezembro de 2026' })).toBeInTheDocument()
  })

  it.each([
    ['Mês anterior', '2026-11', 'novembro de 2026'],
    ['Próximo mês', '2027-01', 'janeiro de 2027'],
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
    expect(await screen.findByRole('link', { name: /31\/12\/2026 22:00–22:50/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'dezembro de 2026' })).toBeInTheDocument()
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
    expect(await screen.findByText('4 atendimentos')).toBeInTheDocument()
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
    expect(await screen.findByRole('link', { name: /Valor não informado$/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sem cobrança$/ })).toBeInTheDocument()
  })

  it('AC-8 · lists each appointment with date, time, patient, amount and situation, leading to its page', async () => {
    // Arrange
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
    const links = (await screen.findAllByRole('link')).map((link) => link.textContent)
    expect(links[0]).toBe('10/12/2026 14:00–14:50Maria OliveiraR$ 1.234,50Pago')
    expect(links.map((text) => /(Pago|Pendente|A realizar|Cancelado)$/.exec(text!)?.[0])).toEqual(['Pago', 'Pendente', 'A realizar', 'Cancelado'])
    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/schedule/a1')
  })

  it('#85 · the list has a title for each column', async () => {
    // Act
    renderFinances()

    // Assert
    const titles = (await screen.findByText('Data e horário')).parentElement
    expect([...titles!.children].map((title) => title.textContent)).toEqual(['Data e horário', 'Paciente', 'Valor', 'Situação'])
  })

  it('AC-9 · a situation filters the list and leaves the totals as they are', async () => {
    // Arrange
    const { user } = renderFinances()
    await screen.findByText('4 atendimentos')

    // Act
    await user.selectOptions(screen.getByLabelText('Situação'), 'Pendente')

    // Assert
    await waitFor(() => expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ situation: 'due', page: 1 })))
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
    expect(vi.mocked(billingApi.summary).mock.calls.every(([filters]) => !('situation' in filters))).toBe(true)
  })

  it('AC-9 · "Todas" removes the filter', async () => {
    // Arrange
    const { user } = renderFinances('/finances?month=2026-12&situation=due')

    // Act
    await user.selectOptions(screen.getByLabelText('Situação'), 'Todas')

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances\?month=2026-12$/)
    await waitFor(() => expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ situation: undefined })))
  })

  it('filters the totals and the list by the patient', async () => {
    // Arrange
    const { user } = renderFinances()
    await screen.findByRole('option', { name: 'Pedro Reis' })

    // Act
    await user.selectOptions(screen.getByLabelText('Filtrar por paciente'), 'Pedro Reis')

    // Assert
    await waitFor(() => expect(billingApi.summary).toHaveBeenLastCalledWith(expect.objectContaining({ patientId: PEDRO_ID })))
    expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ patientId: PEDRO_ID }))
  })

  it('never shows the totals of one patient as of all when the patients do not load', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockRejectedValue(FAILURES[0][1])

    // Act
    renderFinances(`/finances?patientId=${PEDRO_ID}`)

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByLabelText('Filtrar por paciente')).toHaveDisplayValue('Paciente selecionado')
  })

  it('AC-10 · a custom period is applied to the totals and the list', async () => {
    // Arrange
    const { user } = renderFinances()
    await user.click(screen.getByRole('button', { name: 'Período personalizado' }))
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-01' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-12-15' } })

    // Act
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent('/finances?from=2026-12-01&to=2026-12-15')
    expect(screen.getByRole('heading', { name: '01/12/2026 a 15/12/2026' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aplicar' })).toHaveFocus()
    const period = expect.objectContaining({ from: '2026-12-01', to: '2026-12-15' })
    await waitFor(() => expect(billingApi.summary).toHaveBeenLastCalledWith(period))
    expect(billingApi.list).toHaveBeenLastCalledWith(period)
  })

  it('#85 · "Ver por mês" leaves the custom period for the month it starts in', async () => {
    // Arrange
    const { user } = renderFinances('/finances?from=2026-11-10&to=2026-12-15')

    // Act
    await user.click(screen.getByRole('button', { name: 'Ver por mês' }))

    // Assert
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances\?month=2026-11$/)
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeInTheDocument()
    expect(screen.queryByLabelText('De')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Período personalizado' })).toHaveFocus()
  })

  it('#85 · "Período personalizado" takes the place of the months, with the focus on the first date', async () => {
    // Arrange
    const { user } = renderFinances()

    // Act
    await user.click(screen.getByRole('button', { name: 'Período personalizado' }))

    // Assert
    expect(screen.getByLabelText('De')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Próximo mês' })).not.toBeInTheDocument()
  })

  it('#85 · "Situação", which changes only the list, comes after the totals', async () => {
    // Act
    renderFinances()

    // Assert
    const totals = await screen.findByText('Recebido', { selector: 'dt' })
    expect(totals.compareDocumentPosition(screen.getByLabelText('Situação'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('AC-18 · a period that ends before it starts is refused and not applied', async () => {
    // Arrange
    const { user } = renderFinances()
    await user.click(screen.getByRole('button', { name: 'Período personalizado' }))
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-15' } })
    fireEvent.change(screen.getByLabelText('Até'), { target: { value: '2026-12-01' } })

    // Act
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))

    // Assert
    expect(screen.getByRole('alert')).toHaveTextContent(BILLING_MESSAGES.period)
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/finances$/)
  })

  it('AC-11 · "Próxima" shows the next 50', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ page }) =>
      billingList([billed('2026-12-10T17:00:00.000Z')], { total: 51, page }),
    )
    const { user } = renderFinances()

    // Act
    await user.click(await screen.findByRole('button', { name: 'Próxima' }))

    // Assert
    expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
    expect(billingApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, size: 50 }))
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()
    expect(total('Recebido')).toHaveTextContent('R$ 330,50')
    expect(vi.mocked(billingApi.summary).mock.calls.every(([filters]) => !('page' in filters))).toBe(true)
  })

  it('AC-11 · a page that no longer exists gives place to the last one', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ page }) =>
      billingList(page > 1 ? [] : [billed('2026-12-10T17:00:00.000Z')], { total: 50, page }),
    )

    // Act
    renderFinances('/finances?month=2026-12&page=3')

    // Assert
    expect(await screen.findByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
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
    expect(screen.getByText('0 atendimentos')).toBeInTheDocument()
    expect(screen.getAllByText('R$ 0,00')).toHaveLength(3)
  })

  it('AC-17 · an appointment paid in its page is already paid when going back', async () => {
    // Arrange
    const unpaid = { ...appointment('2026-12-10T17:00:00.000Z', { id: 'a1', fee: '200.00' }), notes: null, progressNoteId: null }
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
    await user.click(await screen.findByRole('link', { name: /Maria Oliveira/ }))
    await user.click(await screen.findByRole('button', { name: 'Marcar como pago' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar pagamento' }))
    await screen.findByRole('button', { name: 'Desfazer pagamento' })

    // Act
    await user.click(screen.getByRole('button', { name: 'Voltar do navegador' }))

    // Assert
    expect(await screen.findByRole('link', { name: /Pago$/ })).toBeInTheDocument()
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

  it('#64 · totals already read stay on the screen when reading them again fails', async () => {
    // Arrange
    const { queryClient } = renderFinances()
    await screen.findByText('4 atendimentos')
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
    expect(await screen.findByText('4 atendimentos')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
