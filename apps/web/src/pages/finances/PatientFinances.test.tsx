import { AUTH_MESSAGES, BILLING_MESSAGES } from '@favo/shared'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { billingKeys } from '@/hooks/queryKeys'
import { anamnesesApi, ApiRequestError, billingApi, patientsApi } from '@/lib/api'
import { adult } from '@/pages/patients/fixtures'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { NOT_STARTED } from '@/pages/records/fixtures'
import { renderAt } from '@/test/render'
import { billed, billingList, DECEMBER } from './fixtures'

async function openRecord(query = '') {
  const view = renderAt(`/patients/p1/finances${query}`, '*', <PatientRoutes />)
  await screen.findByRole('heading', { name: 'Financeiro' })
  return { ...view, section: within(screen.getByRole('heading', { name: 'Financeiro' }).parentElement!) }
}

// SPEC-008 and SPEC-022 · the tab "Financeiro" of the patient
describe('PatientFinances', () => {
  beforeEach(() => {
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...adult, id: 'p1' })
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    vi.spyOn(billingApi, 'summary').mockResolvedValue(DECEMBER)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-13, SPEC-022 AC-24 · shows the totals of all time, with how many appointments each one adds up', async () => {
    // Act
    const { section } = await openRecord()

    // Assert
    expect((await section.findByText('Recebido')).nextElementSibling).toHaveTextContent('R$ 330,50')
    expect(section.getAllByRole('definition').map((value) => value.textContent)).toEqual([
      expect.stringMatching('330,50'),
      '2 atendimentos pagos',
      expect.stringMatching('200,00'),
      '1 atendimento',
      expect.stringMatching('200,00'),
      '1 atendimento',
    ])
    expect(section.getByText('Pendente').nextElementSibling).toHaveTextContent('R$ 200,00')
    expect(section.getByText('A realizar').nextElementSibling).toHaveTextContent('R$ 200,00')
    expect(billingApi.summary).toHaveBeenCalledWith({ patientId: 'p1' })
  })

  it('AC-14 · lists what is owed, each leading to its appointment', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockResolvedValue(
      billingList([billed('2026-11-10T17:00:00.000Z', { id: 'a1' }), billed('2026-12-10T17:00:00.000Z', { id: 'a2', fee: '150.00' })]),
    )

    // Act
    const { section } = await openRecord()

    // Assert
    const items = within(await section.findByRole('list', { name: 'Pagamentos pendentes' })).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent(/10\/11\/2026 14:00–14:50.*Pendente.*R\$ 200,00/)
    expect(items[1]).toHaveTextContent(/10\/12\/2026 14:00–14:50.*R\$ 150,00/)
    expect(section.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/schedule/a1', '/schedule/a2'])
    expect(billingApi.list).toHaveBeenCalledWith(expect.objectContaining({ patientId: 'p1', situation: 'due' }))
  })

  it('#125 · keeps the page and the size of what is owed in the address', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ page, size }) =>
      billingList([billed('2026-11-10T17:00:00.000Z')], { total: 45, page, size }),
    )

    // Act
    const { section } = await openRecord('?page=2&size=20')

    // Assert
    expect(await section.findByText('21 a 40 de 45')).toBeInTheDocument()
    expect(billingApi.list).toHaveBeenLastCalledWith({ patientId: 'p1', situation: 'due', page: 2, size: 20 })
  })

  it('#147 · a page of what is owed that fails keeps the totals and the focus in the list', async () => {
    // Arrange
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ page, size }) => {
      if (page === 2) throw new ApiRequestError(500, 'Internal', { message: 'Internal' })
      return billingList([billed('2026-11-10T17:00:00.000Z')], { total: 45, page, size })
    })
    const { user, section } = await openRecord()

    // Act
    await user.click(await section.findByRole('button', { name: 'Próxima página' }))

    // Assert
    expect(await section.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(section.getByRole('region', { name: 'Itens da lista' })).toHaveFocus()
    expect(section.getByText('Recebido')).toBeInTheDocument()
  })

  it('#147 · a page that fails after the totals failed keeps the focus in the list, with a single notice', async () => {
    // Arrange
    const failure = new ApiRequestError(500, 'Internal', { message: 'Internal' })
    vi.spyOn(billingApi, 'summary').mockRejectedValue(failure)
    vi.spyOn(billingApi, 'list').mockImplementation(async ({ page, size }) => {
      if (page === 2) throw failure
      return billingList([billed('2026-11-10T17:00:00.000Z')], { total: 45, page, size })
    })
    const { user, section } = await openRecord()

    // Act
    await user.click(await section.findByRole('button', { name: 'Próxima página' }))

    // Assert
    await waitFor(() => expect(section.queryByRole('listitem')).not.toBeInTheDocument())
    expect(section.getByRole('region', { name: 'Itens da lista' })).toHaveFocus()
    expect(section.getAllByRole('alert')).toHaveLength(1)
  })

  it('#147 · that nothing is owed stays on the screen, with the error, when reading it again fails', async () => {
    // Arrange
    const { section, queryClient } = await openRecord()
    await section.findByText(BILLING_MESSAGES.nothingDue)
    vi.mocked(billingApi.list).mockRejectedValue(new ApiRequestError(500, 'Internal', { message: 'Internal' }))

    // Act
    await act(() => queryClient.invalidateQueries({ queryKey: billingKeys.all }))

    // Assert
    expect(await section.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(section.getByText(BILLING_MESSAGES.nothingDue)).toBeInTheDocument()
  })

  it('AC-15 · says that nothing is owed', async () => {
    // Act
    const { section } = await openRecord()

    // Assert
    expect(await section.findByText(BILLING_MESSAGES.nothingDue)).toBeInTheDocument()
  })

  it('AC-16 · an inactive patient still has the section', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...adult, id: 'p1', active: false })

    // Act
    const { section } = await openRecord()

    // Assert
    expect((await section.findByText('Pendente')).nextElementSibling).toHaveTextContent('R$ 200,00')
  })

  it('AC-21 · a failure shows the error with "Tentar novamente", and no total', async () => {
    // Arrange
    const failure = new ApiRequestError(500, 'Internal', { message: 'Internal' })
    vi.spyOn(billingApi, 'summary').mockRejectedValue(failure)
    vi.spyOn(billingApi, 'list').mockRejectedValue(failure)

    // Act
    const { section } = await openRecord()

    // Assert
    expect(await section.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
    expect(section.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(section.queryByText(/R\$|Nenhum pagamento/)).not.toBeInTheDocument()
  })
})
