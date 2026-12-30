import { PATIENT_MESSAGES } from '@favo/shared'
import { screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { patientsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
import { adultSummary, childSummary, page } from './fixtures'
import { PatientsPage } from './PatientsPage'
import { choose } from '@/test/choose'

function renderPage(path = '/patients') {
  return renderAt(path, '/patients', <PatientsPage />)
}

/** The list, which she leaves and opens again without losing what was already loaded. */
function ListThatCloses() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)}>
        {open ? 'Sair da lista' : 'Voltar para a lista'}
      </button>
      {open && <PatientsPage />}
    </>
  )
}

describe('PatientsPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('AC-4 · shows each patient with name, age and phone, linking to the record', async () => {
    // Arrange
    wideScreen()
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([adultSummary]))

    // Act
    renderPage()

    // Assert
    expect(await screen.findByRole('link', { name: /Maria Oliveira/ })).toHaveAttribute('href', '/patients/p1')
    const row = screen.getByRole('row', { name: /Maria Oliveira/ })
    expect(within(row).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['35 anos', '(11) 91234-5678'])
  })

  it('AC-4 · shows the first guardian of an underage patient without a phone', async () => {
    // Arrange
    wideScreen()
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([childSummary]))

    // Act
    renderPage()

    // Assert
    expect(await screen.findByRole('row', { name: /Lucas Lima/ })).toHaveTextContent('Responsável: Paula Lima · (11) 3456-7890')
  })

  it.each([
    [adultSummary, 'Maria Oliveira35 anos'],
    [childSummary, 'Lucas Lima9 anos. Responsável: Paula Lima'],
    [{ ...adultSummary, active: false }, 'Maria OliveiraInativo35 anos'],
  ])('SPEC-022 AC-14 · on the phone, a row has the name and the age (%#)', async (patient, text) => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockResolvedValue(page([patient]))

    // Act
    renderPage()

    // Assert
    expect((await screen.findByRole('listitem')).textContent).toBe(text)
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

  it('#152 · after a search, tells a screen reader how many were found', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => page(query.search ? [childSummary] : [adultSummary, childSummary]))
    const { user } = renderPage()
    await screen.findByText('2 itens')

    // Act
    await user.type(screen.getByLabelText('Buscar paciente'), 'lucas')

    // Assert
    expect((await screen.findByText('1 item')).parentElement).toHaveAttribute('aria-live', 'polite')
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

  it('#151 · with only inactive patients, says how to see them and not that none was registered', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) =>
      query.status === 'all' ? page([{ ...adultSummary, active: false }]) : page([]),
    )

    // Act
    renderPage()

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.onlyInactive)).toBeInTheDocument()
    expect(screen.queryByText(PATIENT_MESSAGES.noPatients)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cadastrar paciente' })).not.toBeInTheDocument()
  })

  it('#151 · does not say that there are no patients when it could not check the inactive ones', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => {
      if (query.status === 'all') throw new Error('network')
      return page([])
    })

    // Act
    renderPage()

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.queryByText(PATIENT_MESSAGES.noPatients)).not.toBeInTheDocument()
  })

  it('#151 · "Tentar novamente" checks the inactive patients again', async () => {
    // Arrange
    let failing = true
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => {
      if (query.status === 'active') return page([])
      if (failing) throw new Error('network')
      return page([{ ...adultSummary, active: false }])
    })
    const { user } = renderPage()
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    failing = false

    // Act
    await user.click(retry)

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.onlyInactive)).toBeInTheDocument()
  })

  it('#151 · back in the list, does not repeat that there are no patients before checking again', async () => {
    // Arrange
    const list = vi.spyOn(patientsApi, 'list').mockResolvedValue(page([]))
    const { user } = renderAt('/patients', '/patients', <ListThatCloses />)
    await screen.findByText(PATIENT_MESSAGES.noPatients)
    await user.click(screen.getByRole('button', { name: 'Sair da lista' }))
    list.mockImplementation((query) => (query.status === 'all' ? new Promise(() => {}) : Promise.resolve(page([]))))

    // Act
    await user.click(screen.getByRole('button', { name: 'Voltar para a lista' }))

    // Assert
    expect(await screen.findByText('Carregando...')).toBeInTheDocument()
    expect(screen.queryByText(PATIENT_MESSAGES.noPatients)).not.toBeInTheDocument()
  })

  it('#151 · a single "Tentar novamente" is enough when the list and the check failed', async () => {
    // Arrange
    let failing = false
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => {
      if (failing) throw new Error('network')
      return query.status === 'all' ? page([{ ...adultSummary, active: false }]) : page([])
    })
    const { user } = renderAt('/patients', '/patients', <ListThatCloses />)
    await screen.findByText(PATIENT_MESSAGES.onlyInactive)
    await user.click(screen.getByRole('button', { name: 'Sair da lista' }))
    failing = true
    await user.click(screen.getByRole('button', { name: 'Voltar para a lista' }))
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
    failing = false

    // Act
    await user.click(retry)

    // Assert
    expect(await screen.findByText(PATIENT_MESSAGES.onlyInactive)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()
  })

  it('AC-18 · "Próxima" opens the next page, in the address', async () => {
    // Arrange
    const list = vi
      .spyOn(patientsApi, 'list')
      .mockImplementation(async (query) => page([query.page === 1 ? adultSummary : childSummary], 11, query.page, query.size))
    const { user } = renderPage()
    await screen.findByRole('link', { name: /Maria Oliveira/ })

    // Act
    await user.click(screen.getByRole('button', { name: 'Próxima página' }))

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
    expect(await screen.findByText('21 a 40 de 45')).toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith({ search: '', status: 'all', page: 2, size: 20 })
    expect(screen.getByLabelText('Mostrar inativos')).toBeChecked()
    expect(screen.getByTestId('path')).toHaveTextContent('/patients?status=all&page=2&size=20')
  })

  it('#125 · a search goes back to the first page and stays out of the address', async () => {
    // Arrange
    const list = vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => page([adultSummary], 45, query.page, query.size))
    const { user } = renderPage('/patients?page=3&size=20')
    await screen.findByText('41 a 45 de 45')

    // Act
    await user.type(screen.getByLabelText('Buscar paciente'), 'maria')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: 'maria', status: 'active', page: 1, size: 20 }))
    expect(list).not.toHaveBeenCalledWith(expect.objectContaining({ search: 'maria', page: 3 }))
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/patients\?size=20$/)
  })

  it('AC-18 · another size opens the first page and keeps the focus on the choice while it loads', async () => {
    // Arrange
    wideScreen()
    const list = vi
      .spyOn(patientsApi, 'list')
      .mockImplementation((query) =>
        query.size === 10 ? Promise.resolve(page([adultSummary], 45, query.page, query.size)) : new Promise(() => {}),
      )
    const { user } = renderPage('/patients?page=2')
    await screen.findByText('11 a 20 de 45')

    // Act
    await choose(user, 'Itens por página', '20')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ search: '', status: 'active', page: 1, size: 20 }))
    expect(screen.getByLabelText('Itens por página')).toHaveFocus()
    expect(screen.getByLabelText('Itens por página')).toHaveTextContent('20')
    expect(screen.getByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
  })

  it.each([
    ['page', 'Próxima página'],
    ['size', '20'],
  ])('#144 · another %s that does not load keeps the focus in the list, also when trying again', async (_, choice) => {
    // Arrange
    wideScreen()
    let failing = false
    vi.spyOn(patientsApi, 'list').mockImplementation(async (query) => {
      if (failing) throw new Error('network')
      return page([adultSummary], 45, query.page, query.size)
    })
    const { user } = renderPage()
    await screen.findByText('1 a 10 de 45')
    failing = true
    if (choice === 'Próxima página') await user.click(screen.getByRole('button', { name: choice }))
    else await choose(user, 'Itens por página', choice)
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })
    const items = screen.getByRole('region', { name: 'Itens da lista' })
    await waitFor(() => expect(items).toHaveFocus())
    failing = false

    // Act
    await user.click(retry)

    // Assert
    expect(await screen.findByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
    expect(items).toHaveFocus()
  })

  it('#144 · a list that never loaded does not take the focus', async () => {
    // Arrange
    vi.spyOn(patientsApi, 'list').mockRejectedValue(new Error('network'))

    // Act
    renderPage()

    // Assert
    await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })
    expect(document.body).toHaveFocus()
  })
})
