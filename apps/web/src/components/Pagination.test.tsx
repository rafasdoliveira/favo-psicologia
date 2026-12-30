import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ListPosition } from '@/lib/page-param'
import { Pagination } from './Pagination'
import { choose } from '@/test/choose'
import { wideScreen } from '@/test/wide-screen'

function renderPagination({ total, loading = false, ...position }: { total: number; loading?: boolean } & ListPosition) {
  const onPage = vi.fn<(page: number) => void>()
  const onSize = vi.fn<(size: number) => void>()
  const user = userEvent.setup()
  render(<Pagination total={total} position={position} loading={loading} onPage={onPage} onSize={onSize} />)
  return { user, onPage, onSize }
}

describe('Pagination', () => {
  beforeEach(wideScreen)
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('#125 · tells which items of the total are on the screen', () => {
    // Act
    renderPagination({ total: 57, page: 2, size: 10 })

    // Assert
    expect(screen.getByText('11 a 20 de 57')).toBeInTheDocument()
  })

  it('#125 · shows the first, the last and the pages around the current one, which is marked', () => {
    // Act
    renderPagination({ total: 200, page: 10, size: 10 })

    // Assert
    const pages = within(screen.getByRole('navigation', { name: 'Páginas' }))
      .getAllByRole('button', { name: /^Página \d+$/ })
      .map((button) => button.textContent)
    expect(pages).toEqual(['1', '9', '10', '11', '20'])
    expect(screen.getByRole('button', { name: 'Página 10' })).toHaveAttribute('aria-current', 'page')
  })

  it('#125 · says that another page is loading, already with the size chosen', () => {
    // Act
    renderPagination({ total: 57, page: 1, size: 50, loading: true })

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('Carregando...')
    expect(screen.getByLabelText('Itens por página')).toHaveTextContent('50')
  })

  it('#125 · opens the page chosen by its number', async () => {
    // Arrange
    const { user, onPage } = renderPagination({ total: 57, page: 2, size: 10 })

    // Act
    await user.click(screen.getByRole('button', { name: 'Página 3' }))

    // Assert
    expect(onPage).toHaveBeenCalledWith(3)
  })

  it('#125 · SPEC-022 AC-10 · the arrow back is off on the first page', () => {
    // Act
    renderPagination({ total: 15, page: 1, size: 10 })

    // Assert
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeEnabled()
  })

  it('SPEC-022 AC-12 · the arrow forward is off on the last page', () => {
    // Act
    renderPagination({ total: 15, page: 2, size: 10 })

    // Assert
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeDisabled()
  })

  it('SPEC-022 AC-11 · on the phone, says the page between the arrows, without the numbers nor the size', () => {
    // Arrange
    vi.unstubAllGlobals()

    // Act
    renderPagination({ total: 24, page: 1, size: 10 })

    // Assert
    expect(screen.getByRole('status')).toHaveTextContent('1 a 10 de 24')
    const pages = screen.getByRole('navigation', { name: 'Páginas' })
    expect(pages).toHaveTextContent('1 de 3')
    expect(within(pages).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Página anterior', 'Próxima página'])
    expect(screen.queryByLabelText('Itens por página')).not.toBeInTheDocument()
  })

  it('#125 · changes the number of items per page among 10, 20 and 50', async () => {
    // Arrange
    const { user, onSize } = renderPagination({ total: 57, page: 3, size: 10 })

    // Act
    await choose(user, 'Itens por página', '20')

    // Assert
    expect(onSize).toHaveBeenCalledWith(20)
  })

  it('#125 · offers 10, 20 and 50 items per page', async () => {
    // Arrange
    const { user } = renderPagination({ total: 57, page: 3, size: 10 })

    // Act
    await user.click(screen.getByLabelText('Itens por página'))

    // Assert
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['10', '20', '50'])
  })

  it('#125 · keeps the choice of size when everything fits in one page', () => {
    // Act
    renderPagination({ total: 15, page: 1, size: 20 })

    // Assert
    expect(screen.getByLabelText('Itens por página')).toHaveTextContent('20')
    expect(screen.queryByRole('button', { name: 'Próxima página' })).not.toBeInTheDocument()
  })

  it('#125 · shows nothing when the list fits in the smallest page', () => {
    // Act
    const { container } = render(<Pagination total={8} position={{ page: 1, size: 10 }} loading={false} onPage={() => {}} onSize={() => {}} />)

    // Assert
    expect(container).toBeEmptyDOMElement()
  })
})
