import { AUTH_MESSAGES, PLATFORM_TICKET_MESSAGES, SUPPORT_MESSAGES } from '@favo/shared'
import type { PlatformTicket } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ApiRequestError, platformTicketsApi } from '@/lib/api'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
import { findToast } from '@/test/toast'
import { AdminRoutes } from './AdminRoutes'
import { ANSWERED_TICKET, adminTicket, adminTicketList, CLOSED_TICKET, OPEN_TICKET } from './fixtures'

function refused(status: number, message: string, fields?: Record<string, string>) {
  return new ApiRequestError(status, message, { message, ...(fields ? { fields } : {}) })
}

function open(path: string) {
  return renderAt(
    path,
    '*',
    <UnsavedChangesProvider>
      <AdminRoutes />
    </UnsavedChangesProvider>,
  )
}

async function openTicket(ticket: PlatformTicket, path = '/admin/tickets/t1') {
  vi.mocked(platformTicketsApi.get).mockResolvedValue(ticket)
  const view = open(path)
  await screen.findByRole('heading', { name: ticket.subject })
  return view
}

const path = () => screen.getByTestId('path').textContent
const type = (value: string) => fireEvent.change(screen.getByLabelText('Resposta'), { target: { value } })
const button = (name: string) => screen.getByRole('button', { name })
const ANSWER_SENT = { id: 'm3', author: 'platform', text: 'Pode tentar de novo.', sentAt: '2026-12-17T12:00:00.000Z' } as const

// SPEC-015 · Answer and close support tickets
describe('support tickets of the platform', () => {
  beforeEach(() => {
    vi.spyOn(platformTicketsApi, 'list').mockResolvedValue(adminTicketList())
    vi.spyOn(platformTicketsApi, 'get').mockResolvedValue(OPEN_TICKET)
    vi.spyOn(platformTicketsApi, 'answer').mockResolvedValue({
      ...OPEN_TICKET,
      status: 'answered',
      messages: [...OPEN_TICKET.messages, ANSWER_SENT],
    })
    // The ticket on the screen, closed
    vi.spyOn(platformTicketsApi, 'close').mockImplementation(async () => ({ ...(await vi.mocked(platformTicketsApi.get).mock.results[0].value), status: 'closed' }))
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('finding', () => {
    it('AC-1 · lists the open tickets with subject, who opened them and the last message, linking to each', async () => {
      // Arrange
      wideScreen()
      vi.mocked(platformTicketsApi.list).mockResolvedValue(
        adminTicketList([adminTicket('t1'), adminTicket('t2', { subject: 'Senha', openedBy: { name: 'Bia Lima', email: 'bia@exemplo.com' } })]),
      )

      // Act
      open('/admin/tickets')

      // Assert
      expect(await screen.findByRole('link', { name: 'Agenda não abre, Ana Souza, Última mensagem em 16/12/2026 às 09:05' })).toHaveAttribute('href', '/admin/tickets/t1')
      const rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Agenda não abreAna Souzaana.souza@exemplo.comÚltima mensagem em 16/12/2026 às 09:05')
      expect(rows.map((row) => row.textContent?.slice(0, 15))).toEqual(['Agenda não abre', 'SenhaBia Limabi'])
      expect(platformTicketsApi.list).toHaveBeenCalledExactlyOnceWith({ status: 'open', page: 1, size: 10 })
      expect(button('Abertos')).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('group', { name: 'Status do chamado' })).toContainElement(button('Abertos'))
    })

    it.each([
      ['Respondidos', 'answered'],
      ['Fechados', 'closed'],
    ] as const)('AC-2 · "%s" shows the tickets with that status, in the address', async (name, status) => {
      // Arrange
      const { user } = open('/admin/tickets')
      await screen.findByText(PLATFORM_TICKET_MESSAGES.none.open)

      // Act
      await user.click(button(name))

      // Assert
      expect(await screen.findByText(PLATFORM_TICKET_MESSAGES.none[status])).toBeInTheDocument()
      expect(path()).toBe(`/admin/tickets?status=${status}`)
      expect(platformTicketsApi.list).toHaveBeenLastCalledWith({ status, page: 1, size: 10 })
      expect(button(name)).toHaveAttribute('aria-pressed', 'true')
    })

    it('AC-2 · "Abertos" goes back to the open ones', async () => {
      // Arrange
      const { user } = open('/admin/tickets?status=closed')
      await screen.findByText(PLATFORM_TICKET_MESSAGES.none.closed)

      // Act
      await user.click(button('Abertos'))

      // Assert
      expect(await screen.findByText(PLATFORM_TICKET_MESSAGES.none.open)).toBeInTheDocument()
      expect(path()).toBe('/admin/tickets')
    })

    it('AC-2 · a reload keeps the status chosen', async () => {
      // Act
      open('/admin/tickets?status=answered')

      // Assert
      expect(await screen.findByText(PLATFORM_TICKET_MESSAGES.none.answered)).toBeInTheDocument()
      expect(button('Respondidos')).toHaveAttribute('aria-pressed', 'true')
    })

    it('AC-2 · an unknown status in the address shows the open ones', async () => {
      // Act
      open('/admin/tickets?status=pending')

      // Assert
      expect(await screen.findByText(PLATFORM_TICKET_MESSAGES.none.open)).toBeInTheDocument()
      expect(platformTicketsApi.list).toHaveBeenCalledExactlyOnceWith({ status: 'open', page: 1, size: 10 })
    })

    it('AC-3 · "Próxima" opens the next 10, keeping the status', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.list).mockImplementation(async ({ page }) => adminTicketList([adminTicket('t1')], { total: 11, page }))
      const { user } = open('/admin/tickets?status=answered')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Próxima' }))

      // Assert
      expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
      expect(path()).toBe('/admin/tickets?status=answered&page=2')
      expect(platformTicketsApi.list).toHaveBeenLastCalledWith({ status: 'answered', page: 2, size: 10 })
    })

    it('AC-3 · a page past the end shows the last one', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.list).mockImplementation(async ({ page }) => adminTicketList(page === 2 ? [adminTicket('t1')] : [], { total: 11, page }))

      // Act
      open('/admin/tickets?page=9')

      // Assert
      expect(await screen.findByText('Página 2 de 2')).toBeInTheDocument()
      expect(path()).toBe('/admin/tickets?page=2')
    })

    it('AC-3 · changing the status goes back to the first page', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.list).mockImplementation(async ({ page }) => adminTicketList([adminTicket('t1')], { total: 11, page }))
      const { user } = open('/admin/tickets?page=2')
      await screen.findByText('Página 2 de 2')

      // Act
      await user.click(button('Fechados'))

      // Assert
      expect(await screen.findByText('Página 1 de 2')).toBeInTheDocument()
      expect(path()).toBe('/admin/tickets?status=closed')
    })

    it('AC-4 · without open tickets, says so', async () => {
      // Act
      open('/admin/tickets')

      // Assert
      expect(await screen.findByText('Nenhum chamado aberto.')).toBeInTheDocument()
      expect(screen.queryByRole('list')).not.toBeInTheDocument()
    })
  })

  describe('answering and closing', () => {
    it('AC-5 · shows the ticket with who opened it and every message', async () => {
      // Act
      await openTicket(ANSWERED_TICKET)

      // Assert
      expect(screen.getByText('Respondido')).toBeInTheDocument()
      expect(screen.getByText('Aberto por Ana Souza (ana.souza@exemplo.com)')).toBeInTheDocument()
      const [question, answer] = screen.getAllByRole('article')
      expect(within(question).getByText('Ana Souza')).toBeInTheDocument()
      expect(within(question).getByText('16/12/2026 às 09:05')).toBeInTheDocument()
      expect(within(question).getByText(/Não abre/).textContent).toBe('Não abre.\n\nDesde ontem.')
      expect(within(answer).getByText('Equipe da plataforma')).toBeInTheDocument()
      expect(within(answer).getByText('16/12/2026 às 22:30')).toBeInTheDocument()
    })

    it('AC-6 · an answer shows in the ticket, which becomes answered', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type('Pode tentar de novo.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await findToast('Resposta enviada.')).toBeInTheDocument()
      expect(screen.getAllByRole('article')).toHaveLength(2)
      expect(screen.getByText('Pode tentar de novo.')).toBeInTheDocument()
      expect(screen.getByText('Respondido')).toBeInTheDocument()
      expect(screen.queryByLabelText('Resposta')).not.toBeInTheDocument()
      expect(platformTicketsApi.answer).toHaveBeenCalledExactlyOnceWith('t1', { message: 'Pode tentar de novo.' })
    })

    it('AC-6 · after the answer, the focus goes to the title instead of being lost with the form', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type('Pode tentar de novo.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Agenda não abre' })).toHaveFocus())
    })

    it('AC-7 · an empty answer shows the message under the field without sending', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type(' ')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(screen.getByLabelText('Resposta')).toHaveAccessibleDescription(SUPPORT_MESSAGES.message)
      expect(platformTicketsApi.answer).not.toHaveBeenCalled()
    })

    it('#170 · announces the refusal again when it is the same', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      await user.click(button('Enviar resposta'))
      const first = screen.getByRole('alert')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(first).not.toBeInTheDocument()
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })

    it('AC-7 · an answer over the limit shows the message under the field and keeps it', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type('a'.repeat(5001))

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(screen.getByLabelText('Resposta')).toHaveAccessibleDescription(SUPPORT_MESSAGES.messageLimit)
      expect(screen.getByLabelText('Resposta')).toHaveValue('a'.repeat(5001))
    })

    it('AC-7 · shows under the field the message the API answered for it', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.answer).mockRejectedValue(refused(400, AUTH_MESSAGES.invalidData, { message: SUPPORT_MESSAGES.messageLimit }))
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      await waitFor(() => expect(screen.getByLabelText('Resposta')).toHaveAccessibleDescription(SUPPORT_MESSAGES.messageLimit))
      expect(screen.getByLabelText('Resposta')).toHaveValue('Texto')
    })

    it.each([ANSWERED_TICKET, CLOSED_TICKET])('AC-8 · a ticket $status has no answer form', async (ticket) => {
      // Act
      await openTicket(ticket)

      // Assert
      expect(screen.queryByLabelText('Resposta')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Enviar resposta' })).not.toBeInTheDocument()
    })

    it('AC-8 · an answer refused by the status keeps what was typed', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.answer).mockRejectedValue(refused(409, SUPPORT_MESSAGES.noReplyNow))
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText(SUPPORT_MESSAGES.noReplyNow)).toBeInTheDocument()
      expect(screen.getByLabelText('Resposta')).toHaveValue('Texto')
    })

    it('AC-9 · "Fechar chamado" asks first, saying what happens', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED_TICKET)

      // Act
      await user.click(button('Fechar chamado'))

      // Assert
      const dialog = screen.getByRole('alertdialog', { name: 'Fechar este chamado?' })
      expect(dialog).toHaveAccessibleDescription('Quem abriu não poderá mais responder nele.')
      expect(within(dialog).getByRole('button', { name: 'Fechar chamado' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
      expect(platformTicketsApi.close).not.toHaveBeenCalled()
    })

    it('AC-9 · the question says that an answer typed will be lost', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')

      // Act
      await user.click(button('Fechar chamado'))

      // Assert
      expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Quem abriu não poderá mais responder nele. O texto digitado será perdido.')
    })

    it.each([OPEN_TICKET, ANSWERED_TICKET])('AC-9 · once confirmed, a ticket $status is closed and only read', async (ticket) => {
      // Arrange
      const { user } = await openTicket(ticket)
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      expect(await findToast('Chamado fechado.')).toBeInTheDocument()
      expect(screen.getByText('Fechado')).toBeInTheDocument()
      expect(platformTicketsApi.close).toHaveBeenCalledExactlyOnceWith('t1', { lastMessageId: ticket.messages[ticket.messages.length - 1].id })
      expect(screen.queryByRole('button', { name: 'Fechar chamado' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Resposta')).not.toBeInTheDocument()
    })

    it('AC-9 · a closed ticket cannot be closed again', async () => {
      // Act
      await openTicket(CLOSED_TICKET)

      // Assert
      expect(screen.queryByRole('button', { name: 'Fechar chamado' })).not.toBeInTheDocument()
    })

    it('AC-10 · a message that arrived in the meantime keeps the ticket and what was typed', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.close).mockRejectedValue(refused(409, PLATFORM_TICKET_MESSAGES.newMessage))
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      expect(await screen.findByText(PLATFORM_TICKET_MESSAGES.newMessage)).toBeInTheDocument()
      expect(screen.getByText('Aberto')).toBeInTheDocument()
      expect(screen.getByLabelText('Resposta')).toHaveValue('Texto')
    })
  })

  describe('leaving and failures', () => {
    it('AC-11 · a link asks before losing an answer', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')

      // Act
      await user.click(screen.getByRole('link', { name: 'Voltar para os chamados' }))

      // Assert
      const dialog = screen.getByRole('alertdialog', { name: 'Sair sem enviar?' })
      expect(dialog).toHaveAccessibleDescription('O texto digitado será perdido.')
      expect(path()).toBe('/admin/tickets/t1')
    })

    it('AC-11 · closing the tab asks for confirmation', async () => {
      // Arrange
      await openTicket(OPEN_TICKET)
      type('Texto')
      const closing = new Event('beforeunload', { cancelable: true })

      // Act
      act(() => void window.dispatchEvent(closing))

      // Assert
      expect(closing.defaultPrevented).toBe(true)
    })

    it('the link back returns to the list where the admin was', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED_TICKET, '/admin/tickets/t1?status=answered&page=2')

      // Act
      await user.click(screen.getByRole('link', { name: 'Voltar para os chamados' }))

      // Assert
      expect(path()).toBe('/admin/tickets?status=answered&page=2')
    })

    it.each(FAILURES)('AC-12 · %s while answering keeps what was typed', async (_, failure) => {
      // Arrange
      vi.mocked(platformTicketsApi.answer).mockRejectedValue(failure)
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Resposta')).toHaveValue('Texto')
    })

    it.each(FAILURES)('AC-12 · %s while closing keeps the ticket and what was typed', async (_, failure) => {
      // Arrange
      vi.mocked(platformTicketsApi.close).mockRejectedValue(failure)
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Resposta')).toHaveValue('Texto')
    })

    it('AC-12 · without a connection, the answer fails at once and keeps what was typed', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.answer).mockRejectedValue(OFFLINE)
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')
      onlineManager.setOnline(false)

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Resposta')).toHaveValue('Texto')
    })

    it('AC-12 · the list that did not load can be tried again', async () => {
      // Arrange
      // Twice: a failure of the network is tried again once by itself
      vi.mocked(platformTicketsApi.list).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = open('/admin/tickets')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByText(PLATFORM_TICKET_MESSAGES.none.open)).toBeInTheDocument()
    })

    it('AC-12 · the ticket that did not load can be tried again', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.get).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = open('/admin/tickets/t1')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByRole('heading', { name: 'Agenda não abre' })).toBeInTheDocument()
    })

    it('AC-12 · after a failure to close, the focus goes to the title instead of being lost with the button', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.close).mockRejectedValue(OFFLINE)
      const { user } = await openTicket(OPEN_TICKET)
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      await screen.findByText(AUTH_MESSAGES.unexpected)
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Agenda não abre' })).toHaveFocus())
    })

    it('#128 · giving up closing gives the focus back to the button "Fechar chamado"', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))

      // Assert
      await waitFor(() => expect(button('Fechar chamado')).toHaveFocus())
    })

    it('AC-13 · the way to the tickets keeps the list the admin came from', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.get).mockRejectedValue(refused(404, SUPPORT_MESSAGES.notFound))

      // Act
      open('/admin/tickets/t9?status=closed')

      // Assert
      expect(await screen.findByRole('link', { name: 'Ver chamados' })).toHaveAttribute('href', '/admin/tickets?status=closed')
    })

    it('AC-13 · a ticket that does not exist says so, with the way to the tickets', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.get).mockRejectedValue(refused(404, SUPPORT_MESSAGES.notFound))

      // Act
      open('/admin/tickets/t9')

      // Assert
      expect(await screen.findByText('Chamado não encontrado.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ver chamados' })).toHaveAttribute('href', '/admin/tickets')
    })
  })
})
