import { PATIENT_MESSAGES } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { patientsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { adultSummary, childSummary, page } from './fixtures'
import { PatientsPage } from './PatientsPage'

function renderPage() {
  return renderAt('/patients', '/patients', <PatientsPage />)
}

describe('PatientsPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-4 · shows each patient with name, age and phone, linking to the record', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary]))

    // Act
    renderPage()

    // Assert
    const item = await screen.findByRole('link', { name: /Maria Oliveira/ })
    expect(item).toHaveAttribute('href', '/patients/p1')
    expect(item).toHaveTextContent('35 anos')
    expect(item).toHaveTextContent('(11) 91234-5678')
  })

  it('AC-4 · shows the first guardian of an underage patient without a phone', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([childSummary]))

    // Act
    renderPage()

    // Assert
    const item = await screen.findByRole('link', { name: /Lucas Lima/ })
    expect(item).toHaveTextContent('Responsável: Paula Lima · (11) 3456-7890')
  })

  it('AC-5 · searches by the text typed', async () => {
    // Arrange
    const list = vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary]))
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })

    // Act
    await user.type(screen.getByLabelText('Buscar paciente'), 'joao')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: 'joao', status: 'active', page: 1, size: 50 }))
  })

  it('AC-5 · says when no patient matches the search', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockImplementation((query) =>
      Promise.resolve(query.search ? page([]) : page([adultSummary])),
    )
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })

    // Act
    await user.type(screen.getByLabelText('Buscar paciente'), 'xavier')

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.noMatch('xavier'))).toBeInTheDocument()
  })

  it('AC-8 · "Mostrar inativos" lists the inactive patients with their label', async () => {
    // Arrange
    const list = vi
      .spyOn(patientsApi, 'list')
      .mockImplementation((query) =>
        Promise.resolve(
          query.status === 'all' ? page([adultSummary, { ...childSummary, active: false }]) : page([adultSummary]),
        ),
      )
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })

    // Act
    await user.click(screen.getByLabelText('Mostrar inativos'))

    // Assert
    const inactive = await screen.findByRole('link', { name: /Lucas Lima/ })
    expect(within(inactive).getByText('Inativo')).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ search: '', status: 'all', page: 1, size: 50 })
  })

  it('AC-17 · shows the empty state with the button to register', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([]))

    // Act
    renderPage()

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.noPatients)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cadastrar paciente' })).toHaveAttribute('href', '/patients/new')
  })

  it('AC-18 · "Mostrar mais" adds the next page', async () => {
    // Arrange
    const list = vi
      .spyOn(patientsApi, 'list')
      .mockImplementation((query) =>
        Promise.resolve(query.page === 1 ? page([adultSummary], 2) : page([childSummary], 2, 2)),
      )
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })

    // Act
    await user.click(screen.getByRole('button', { name: 'Mostrar mais' }))

    // Assert
    expect(await screen.findByRole('link', { name: /Lucas Lima/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ search: '', status: 'active', page: 2, size: 50 })
    expect(screen.queryByRole('button', { name: 'Mostrar mais' })).not.toBeInTheDocument()
  })

  it('#85 · the foot of the list says how many are shown, with "Pacientes por página"', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary], 2))

    // Act
    renderPage()

    // Assert
    const count = await screen.findByText('1 de 2 pacientes')
    expect(screen.getByRole('list').compareDocumentPosition(count)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getByRole('list').compareDocumentPosition(screen.getByLabelText('Pacientes por página'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('AC-18 · "Pacientes por página" reloads the list from the first patient', async () => {
    // Arrange
    const list = vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary], 1))
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })

    // Act
    await user.selectOptions(screen.getByLabelText('Pacientes por página'), '25')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: '', status: 'active', page: 1, size: 25 }))
  })
})
