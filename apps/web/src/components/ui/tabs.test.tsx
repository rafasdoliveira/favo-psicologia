import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { useTabParam } from '@/hooks/useTabParam'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs'

const STATUSES = ['open', 'answered', 'closed'] as const

function TicketTabs() {
  const [tab, setTab] = useTabParam(STATUSES)
  const location = useLocation()
  return (
    <>
      <Tabs value={tab} onValueChange={(value) => setTab(value as (typeof STATUSES)[number])}>
        <TabsList aria-label="Situação">
          <TabsTrigger value="open">Abertos</TabsTrigger>
          <TabsTrigger value="answered">Respondidos</TabsTrigger>
          <TabsTrigger value="closed">Fechados</TabsTrigger>
        </TabsList>
        <TabsContent value="open">Chamados abertos</TabsContent>
        <TabsContent value="answered">Chamados respondidos</TabsContent>
        <TabsContent value="closed">Chamados fechados</TabsContent>
      </Tabs>
      <output data-testid="location">{location.search}</output>
    </>
  )
}

function renderTabs(path = '/support') {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <TicketTabs />
    </MemoryRouter>,
  )
  return user
}

describe('Tabs', () => {
  it('#128 · are announced as tabs, with the first one selected', () => {
    // Act
    renderTabs()

    // Assert
    expect(screen.getByRole('tablist', { name: 'Situação' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Abertos' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'Abertos' })).toHaveTextContent('Chamados abertos')
  })

  it('#128 · change with the arrow keys', async () => {
    // Arrange
    const user = renderTabs()
    await user.click(screen.getByRole('tab', { name: 'Abertos' }))

    // Act
    await user.keyboard('{ArrowRight}')

    // Assert
    expect(screen.getByRole('tab', { name: 'Respondidos' })).toHaveFocus()
    expect(await screen.findByRole('tabpanel', { name: 'Respondidos' })).toHaveTextContent('Chamados respondidos')
  })

  it('#128 · keep the selected tab in the address, without the page of the list before', async () => {
    // Arrange
    const user = renderTabs('/support?page=3')

    // Act
    await user.click(screen.getByRole('tab', { name: 'Fechados' }))

    // Assert
    expect(screen.getByTestId('location')).toHaveTextContent(/^\?tab=closed$/)
  })

  it('#128 · open the tab of the address, as after a reload', () => {
    // Act
    renderTabs('/support?tab=answered')

    // Assert
    expect(screen.getByRole('tab', { name: 'Respondidos' })).toHaveAttribute('aria-selected', 'true')
  })

  it('#128 · open the first tab when the address names one that does not exist', () => {
    // Act
    renderTabs('/support?tab=lixo')

    // Assert
    expect(screen.getByRole('tab', { name: 'Abertos' })).toHaveAttribute('aria-selected', 'true')
  })

  it('#128 · leave the first tab out of the address', async () => {
    // Arrange
    const user = renderTabs('/support?tab=closed')

    // Act
    await user.click(screen.getByRole('tab', { name: 'Abertos' }))

    // Assert
    expect(screen.getByTestId('location')).toBeEmptyDOMElement()
  })
})
