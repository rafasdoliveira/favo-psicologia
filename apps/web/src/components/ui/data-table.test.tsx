import { AUTH_MESSAGES } from '@favo/shared'
import { render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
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

describe('DataTable', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('#124 · from 1024 px shows the titles of the columns and a row per item', () => {
    // Arrange
    wideScreen()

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
    wideScreen()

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
    ['row', wideScreen],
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

  describe('what a screen reader hears', () => {
    const list = (total: number, page = 1) => ({
      list: { total, page, size: 10 },
      position: { page, size: 10 as const },
      loading: false,
      onPage: () => {},
      onSize: () => {},
    })
    /** Of the list with its foot, without the regions of the app around it. */
    const announced = () => {
      const surface = screen.getByRole('region', { name: 'Itens da lista' }).parentElement!
      return [...surface.querySelectorAll('[aria-live], output')].map((region) => region.textContent)
    }

    it.each([
      [ROOMS, 2, 1, '2 itens'],
      [ROOMS.slice(1), 1, 1, '1 item'],
      [ROOMS, 1045, 2, '1.045 itens, página 2 de 105'],
    ])('#152 · how many items there are, only once', (items, total, page, message) => {
      // Act
      renderTable({ items, paging: list(total, page) })

      // Assert
      expect(announced()).toEqual([message])
    })

    it('#152 · that another page is loading, outside of what is busy', () => {
      // Act
      renderTable({ paging: { ...list(45), position: { page: 2, size: 10 }, loading: true } })

      // Assert
      expect(announced()).toEqual(['Carregando página 2...'])
      expect(screen.getByText('Carregando página 2...').closest('[aria-busy="true"]')).toBeNull()
      expect(screen.getByRole('list', { name: 'Salas' }).closest('[aria-busy="true"]')).toBeInTheDocument()
    })

    it('#152 · that nothing was found', () => {
      // Act
      renderTable({ items: [], noMatch: { message: 'Nenhuma sala encontrada.', onClear: () => {} }, paging: list(0) })

      // Assert
      expect(announced()).toEqual(['Nenhuma sala encontrada.'])
    })

    const table = (props: Partial<ComponentProps<typeof DataTable<Room>>>) => (
      <MemoryRouter>
        <DataTable label="Salas" columns={COLUMNS} items={ROOMS} idOf={(room) => room.id} query={LOADED} empty="Nenhuma sala ainda." {...props} />
      </MemoryRouter>
    )

    it('#152 · in the same place, and whole, while a search loads and when it ends', () => {
      // Arrange
      const { container, rerender } = render(table({ items: undefined, query: { ...LOADED, isPending: true } }))
      const region = container.querySelector('[aria-live]')

      // Act
      rerender(table({ paging: list(2) }))

      // Assert
      expect(region).toBeInTheDocument()
      expect(region).toHaveTextContent('2 itens')
      expect(region).toHaveAttribute('aria-atomic', 'true')
    })

    it('#152 · the same count again when the items are others', () => {
      // Arrange
      const { rerender } = render(table({ items: ROOMS.slice(0, 1), paging: list(1) }))
      const before = screen.getByText('1 item')

      // Act
      rerender(table({ items: ROOMS.slice(1), paging: list(1) }))

      // Assert
      expect(screen.getByText('1 item')).not.toBe(before)
    })
  })

  it('#124 · the action of an item is on its row', () => {
    // Arrange
    wideScreen()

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
