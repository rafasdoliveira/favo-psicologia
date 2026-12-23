import { AUTH_MESSAGES } from '@favo/shared'
import { screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAt } from '@/test/render'
import { columnsOf, DataTable } from './data-table'

interface Room {
  id: string
  name: string
  city: string
  seats: number
}

const ROOMS: Room[] = [
  { id: 'r1', name: 'Sala Azul', city: 'São Paulo', seats: 4 },
  { id: 'r2', name: 'Sala Verde', city: 'Santos', seats: 12 },
]

const column = columnsOf<Room>()
const COLUMNS = [
  column.accessor('name', { header: 'Sala', meta: { card: 'title' } }),
  column.accessor('city', { header: 'Cidade' }),
  column.accessor('seats', { header: 'Lugares', meta: { align: 'right' } }),
]

const LOADED = { isPending: false, isError: false, refetch: () => {} }

function renderTable(props: Partial<ComponentProps<typeof DataTable<Room>>> = {}) {
  return renderAt(
    '/rooms',
    '/rooms',
    <DataTable label="Salas" columns={COLUMNS} items={ROOMS} idOf={(room) => room.id} query={LOADED} empty="Nenhuma sala ainda." {...props} />,
  )
}

/** A screen from 1024 px: jsdom has no media queries, and the list is then in cards, as on a phone. */
function wide() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(min-width: 1024px)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

describe('DataTable', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('#124 · from 1024 px shows the titles of the columns and a row per item', () => {
    // Arrange
    wide()

    // Act
    renderTable()

    // Assert
    const table = within(screen.getByRole('table', { name: 'Salas' }))
    expect(table.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Sala', 'Cidade', 'Lugares'])
    expect(table.getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual(['Sala AzulSão Paulo4', 'Sala VerdeSantos12'])
    expect(table.getByRole('rowheader', { name: 'Sala Azul' })).toBeInTheDocument()
  })

  it('#124 · below 1024 px shows a card per item, each value with its label', () => {
    // Act
    renderTable()

    // Assert
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    const [first, ...others] = within(screen.getByRole('list', { name: 'Salas' })).getAllByRole('listitem')
    expect(others).toHaveLength(1)
    expect(first).toHaveTextContent('Sala Azul')
    expect(within(first).getAllByRole('term').map((term) => term.textContent)).toEqual(['Cidade', 'Lugares'])
    expect(within(first).getAllByRole('definition').map((value) => value.textContent)).toEqual(['São Paulo', '4'])
  })

  it('#146 · each cell of a row opens the item by itself, with a single link for the keyboard and the screen reader', () => {
    // Arrange
    wide()

    // Act
    renderTable({ linkTo: (room) => `/rooms/${room.id}` })

    // Assert
    const row = screen.getByRole('row', { name: /Sala Verde/ })
    const cells = [within(row).getByRole('rowheader'), ...within(row).getAllByRole('cell')]
    expect(cells.map((cell) => cell.querySelector('a')?.getAttribute('href'))).toEqual(['/rooms/r2', '/rooms/r2', '/rooms/r2'])
    expect(within(row).getAllByRole('link')).toEqual([within(row).getByRole('link', { name: 'Sala Verde' })])
    expect([...row.querySelectorAll('a')].filter((link) => link.tabIndex >= 0)).toHaveLength(1)
  })

  it('#124 · says that it is loading, without saying that there is nothing', () => {
    // Act
    renderTable({ items: undefined, query: { ...LOADED, isPending: true } })

    // Assert
    expect(screen.getByText('Carregando...')).toBeInTheDocument()
    expect(screen.queryByText('Nenhuma sala ainda.')).not.toBeInTheDocument()
  })

  it('#124 · a failure offers to try again', async () => {
    // Arrange
    const refetch = vi.fn<() => void>()
    const { user } = renderTable({ items: undefined, query: { isPending: false, isError: true, refetch } })

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    // Assert
    expect(screen.getByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('#124 · without items says so', () => {
    // Act
    renderTable({ items: [] })

    // Assert
    expect(screen.getByText('Nenhuma sala ainda.')).toBeInTheDocument()
  })

  it('#124 · a filter that finds nothing says so, keeps the filters and can be cleared', async () => {
    // Arrange
    const onClear = vi.fn<() => void>()
    const { user } = renderTable({ items: [], filters: <input aria-label="Buscar" />, noMatch: { message: 'Nenhuma sala encontrada.', onClear } })

    // Act
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }))

    // Assert
    expect(onClear).toHaveBeenCalledOnce()
    expect(screen.getByText('Nenhuma sala encontrada.')).toBeInTheDocument()
    expect(screen.queryByText('Nenhuma sala ainda.')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Buscar')).toBeInTheDocument()
  })

  it.each([
    ['row', wide],
    ['card', () => {}],
  ])('#124 · a %s that is a link is reached and opened with the keyboard', async (_, screenSize) => {
    // Arrange
    screenSize()
    const { user } = renderTable({ linkTo: (room) => `/rooms/${room.id}` })
    await user.tab()
    await user.tab()

    // Act
    await user.keyboard('{Enter}')

    // Assert
    expect(await screen.findByText('/rooms/r2')).toBeInTheDocument()
  })

  it('#124 · the action of an item is on its row', () => {
    // Arrange
    wide()

    // Act
    renderTable({ action: { title: 'Ação', of: (room) => <button type="button">Reservar {room.name}</button> } })

    // Assert
    const table = within(screen.getByRole('table', { name: 'Salas' }))
    expect(table.getByRole('columnheader', { name: 'Ação' })).toBeInTheDocument()
    expect(within(table.getAllByRole('row')[2]).getByRole('button', { name: 'Reservar Sala Verde' })).toBeInTheDocument()
  })

  it('#124 · the pages are at the foot, and another one is read from its start', async () => {
    // Arrange
    const onPage = vi.fn<(page: number) => void>()
    const { user } = renderTable({
      paging: { list: { total: 25, page: 1, size: 10 }, position: { page: 1, size: 10 }, loading: false, onPage, onSize: () => {} },
    })

    // Act
    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    // Assert
    expect(onPage).toHaveBeenCalledExactlyOnceWith(2)
    expect(screen.getByRole('region', { name: 'Itens da lista' })).toHaveFocus()
  })

  it('#124 · a page past the end gives place to the last one, keeping the filters', () => {
    // Arrange
    const onPage = vi.fn<(page: number, replace?: boolean) => void>()

    // Act
    renderTable({
      items: [],
      filters: <input aria-label="Buscar" />,
      paging: { list: { total: 25, page: 9, size: 10 }, position: { page: 9, size: 10 }, loading: false, onPage, onSize: () => {} },
    })

    // Assert
    expect(onPage).toHaveBeenCalledWith(3, true)
    expect(screen.queryByText('Nenhuma sala ainda.')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Buscar')).toBeInTheDocument()
  })
})
