import { PATIENT_MESSAGES } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { patientsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { adultSummary, childSummary, page } from './fixtures'
import { PatientsPage } from './PatientsPage'

function renderPage(path = '/patients') {
  return renderAt(path, '/patients', <PatientsPage />)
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
    expect(await screen.findByRole('link', { name: /Maria Oliveira/ })).toHaveAttribute('href', '/patients/p1')
    const item = screen.getByRole('listitem')
    expect(item).toHaveTextContent('35 anos')
    expect(item).toHaveTextContent('(11) 91234-5678')
  })

  it('AC-4 · shows the first guardian of an underage patient without a phone', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([childSummary]))

    // Act
    renderPage()

    // Assert
    const item = await screen.findByRole('listitem')
    expect(item).toHaveTextContent('Lucas Lima')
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
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: 'joao', status: 'active', page: 1, size: 10 }))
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

  it('#146 · "Limpar busca" brings the patients back, with the focus on the search', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockImplementation((query) =>
      Promise.resolve(query.search ? page([]) : page([adultSummary])),
    )
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })
    await user.type(screen.getByLabelText('Buscar paciente'), 'xavier')

    // Act
    await user.click(await screen.findByRole('button', { name: 'Limpar busca' }))

    // Assert
    expect(await screen.findByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar paciente')).toHaveValue('')
    expect(screen.getByLabelText('Buscar paciente')).toHaveFocus()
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
    expect(list).toHaveBeenLastCalledWith({ search: '', status: 'all', page: 1, size: 10 })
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

  it('AC-18 · "Próxima" opens the next page, in the address', async () => {
    // Arrange
    const list = vi
      .spyOn(patientsApi, 'list')
      .mockImplementation(async (query) => page([query.page === 1 ? adultSummary : childSummary], 11, query.page, query.size))
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })

    // Act
    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    // Assert
    expect(await screen.findByRole('link', { name: /Lucas Lima/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Maria Oliveira/ })).not.toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ search: '', status: 'active', page: 2, size: 10 })
    expect(screen.getByTestId('path')).toHaveTextContent('/patients?page=2')
    expect(screen.getByRole('region', { name: 'Itens da lista' })).toHaveFocus()
  })

  it('#125 · an address with the page, the size and the inactive ones opens the list there', async () => {
    // Arrange
    const list = vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => page([adultSummary], 45, query.page, query.size))

    // Act
    renderPage('/patients?status=all&page=2&size=20')

    // Assert
    expect(await screen.findByText('21–40 de 45')).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ search: '', status: 'all', page: 2, size: 20 })
    expect(screen.getByLabelText('Mostrar inativos')).toBeChecked()
    expect(screen.getByTestId('path')).toHaveTextContent('/patients?status=all&page=2&size=20')
  })

  it('#125 · a search goes back to the first page and stays out of the address', async () => {
    // Arrange
    const list = vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => page([adultSummary], 45, query.page, query.size))
    const { user } = renderPage('/patients?page=3&size=20')
    await screen.findByText('41–45 de 45')

    // Act
    await user.type(screen.getByLabelText('Buscar paciente'), 'maria')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: 'maria', status: 'active', page: 1, size: 20 }))
    expect(list).not.toHaveBeenCalledWith(expect.objectContaining({ search: 'maria', page: 3 }))
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients\?size=20$/)
  })

  it('AC-18 · another size opens the first page and keeps the focus on the choice while it loads', async () => {
    // Arrange
    const list = vi
      .spyOn(patientsApi, 'list')
      .mockImplementation((query) =>
        query.size === 10 ? Promise.resolve(page([adultSummary], 45, query.page, query.size)) : new Promise(() => {}),
      )
    const { user } = renderPage('/patients?page=2')
    await screen.findByText('11–20 de 45')

    // Act
    await user.selectOptions(screen.getByLabelText('Itens por página'), '20')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: '', status: 'active', page: 1, size: 20 }))
    expect(screen.getByLabelText('Itens por página')).toHaveFocus()
    expect(screen.getByLabelText('Itens por página')).toHaveValue('20')
    expect(screen.getByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
  })
})
