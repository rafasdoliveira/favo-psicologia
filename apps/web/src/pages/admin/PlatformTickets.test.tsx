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

/** 12:00 of 17/12/2026 in Brasília. */
const NOW = new Date('2026-12-17T15:00:00Z')

// SPEC-015 · Answer and close support tickets
describe('support tickets of the platform', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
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
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // SPEC-024 · Follow support tickets as a history
  describe('finding', () => {
    it('SPEC-024 AC-21 · lists every ticket, with the account of each, and no way to open one', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.list).mockResolvedValue(adminTicketList([adminTicket('t1')]))

      // Act
      open('/admin/tickets')

      // Assert
      const link = await screen.findByRole('link', { name: /Agenda não abre/ })
      expect(link).toHaveTextContent('Agenda não abreConsultório Ana SouzaCH-1038 · 16/12, 09:05Aberto')
      expect(link).toHaveAttribute('href', '/admin/tickets/t1')
      expect(platformTicketsApi.list).toHaveBeenLastCalledWith({ search: '', status: undefined, page: 1, size: 10 })
      expect(screen.getByPlaceholderText('Assunto, código ou conta')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Abrir chamado' })).not.toBeInTheDocument()
    })

    it('SPEC-024 AC-21 · nothing found says where it looked', async () => {
      // Arrange
      wideScreen()

      // Act
      open('/admin/tickets?search=nada')

      // Assert
      expect(await screen.findByText('Nenhum chamado tem esse assunto, código ou conta.')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Abrir chamado' })).not.toBeInTheDocument()
    })

    it('SPEC-024 AC-21 · without any ticket, only says so', async () => {
      // Act
      open('/admin/tickets')

      // Assert
      expect(await screen.findByText('Nenhum chamado ainda')).toBeInTheDocument()
      expect(screen.queryByLabelText('Buscar nos chamados')).not.toBeInTheDocument()
    })
  })

  describe('answering and closing', () => {
    it('SPEC-024 AC-22 · shows an open ticket with its account, who opened it and what is waited for', async () => {
      // Act
      await openTicket({ ...OPEN_TICKET, openedAt: '2026-12-17T12:00:00.000Z', messages: [{ ...OPEN_TICKET.messages[0], sentAt: '2026-12-17T12:00:00.000Z' }] })

      // Assert
      expect(screen.getByText('Consultório Ana Souza. Aberto hoje.')).toBeInTheDocument()
      expect(screen.getByText('ana.souza@exemplo.com')).toBeInTheDocument()
      expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'Ana Souza abriu o chamado17/12/2026, 09:00',
        'Ana Souza17/12/2026, 09:00Não abre.\n\nDesde ontem.',
        'Aguardando a sua resposta',
      ])
    })

    it('SPEC-024 AC-22 · answering the last open ticket keeps it on the screen', async () => {
      // Arrange
      wideScreen()
      vi.mocked(platformTicketsApi.list).mockResolvedValueOnce(adminTicketList([adminTicket('t1')])).mockResolvedValue(adminTicketList([]))
      const { user } = open('/admin/tickets?status=open')
      await screen.findByLabelText('Resposta')
      type('Pode tentar de novo.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText('Nenhum chamado encontrado')).toBeInTheDocument()
      expect(screen.getByText('Pode tentar de novo.')).toBeVisible()
    })

    it('SPEC-024 AC-30 · while it loads, neither the list nor the conversation says there is nothing', () => {
      // Arrange
      wideScreen()
      vi.mocked(platformTicketsApi.list).mockReturnValue(new Promise(() => {}))
      vi.mocked(platformTicketsApi.get).mockReturnValue(new Promise(() => {}))

      // Act
      open('/admin/tickets/t1')

      // Assert
      expect(screen.getAllByText('Carregando...')).toHaveLength(2)
      expect(screen.queryByText(SUPPORT_MESSAGES.none)).not.toBeInTheDocument()
    })

    it('SPEC-024 AC-22 · an answered ticket waits for who opened it', async () => {
      // Act
      await openTicket(ANSWERED_TICKET)

      // Assert
      expect(screen.getByText('Aguardando a resposta de Ana Souza')).toBeInTheDocument()
    })

    it.each([
      ['user', 'Ana Souza fechou o chamado'],
      ['platform', 'A equipe fechou o chamado'],
    ] as const)('SPEC-024 AC-24 · says who closed it: %s', async (closedBy, text) => {
      // Act
      await openTicket({ ...CLOSED_TICKET, closedBy })

      // Assert
      expect(screen.getByText(text)).toBeInTheDocument()
    })

    it('AC-6 · an answer shows in the ticket, which becomes answered', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type('Pode tentar de novo.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await findToast('Resposta enviada.')).toBeInTheDocument()
      expect(screen.getByText('Pode tentar de novo.')).toBeInTheDocument()
      expect(screen.getByText('Respondido')).toBeInTheDocument()
      expect(screen.queryByLabelText('Resposta')).not.toBeInTheDocument()
      expect(platformTicketsApi.answer).toHaveBeenCalledExactlyOnceWith('t1', { message: 'Pode tentar de novo.', lastMessageId: OPEN_TICKET.messages[0].id })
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

    it('SPEC-024 AC-23 · a message that arrived before the answer is shown, and what was typed can then be sent', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.answer).mockRejectedValueOnce(refused(409, PLATFORM_TICKET_MESSAGES.newMessage))
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')
      const added = { id: 'm9', author: 'user', text: 'No Chrome também.', sentAt: '2026-12-17T12:00:00.000Z' } as const
      vi.mocked(platformTicketsApi.get).mockResolvedValue({ ...OPEN_TICKET, messages: [...OPEN_TICKET.messages, added] })
      await user.click(button('Enviar resposta'))
      expect(await screen.findByText('No Chrome também.')).toBeInTheDocument()
      expect(screen.getByText('Chegou uma mensagem nova neste chamado. Leia antes de responder.')).toBeInTheDocument()

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      await waitFor(() => expect(platformTicketsApi.answer).toHaveBeenLastCalledWith('t1', { message: 'Texto', lastMessageId: 'm9' }))
    })

    it('AC-9 · "Fechar chamado" asks first, saying what happens', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED_TICKET)

      // Act
      await user.click(button('Fechar chamado'))

      // Assert
      const dialog = screen.getByRole('alertdialog', { name: 'Fechar este chamado?' })
      expect(dialog).toHaveAccessibleDescription('Ele não poderá ser reaberto. Quem abriu pode vincular um chamado novo a este pelo código.')
      expect(within(dialog).getByRole('button', { name: 'Fechar chamado' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Voltar' })).toBeInTheDocument()
      expect(platformTicketsApi.close).not.toHaveBeenCalled()
    })

    it('AC-9 · the question says that an answer typed will be lost', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')

      // Act
      await user.click(button('Fechar chamado'))

      // Assert
      expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(`${PLATFORM_TICKET_MESSAGES.closeEffect} O texto digitado será perdido.`)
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
      vi.mocked(platformTicketsApi.close).mockRejectedValue(refused(409, SUPPORT_MESSAGES.newMessage))
      const { user } = await openTicket(OPEN_TICKET)
      type('Texto')
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      expect(await screen.findByText(SUPPORT_MESSAGES.newMessage)).toBeInTheDocument()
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
      await user.click(screen.getByRole('link', { name: 'Chamados' }))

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
      await user.click(screen.getByRole('link', { name: 'Chamados' }))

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
      expect(await screen.findByText(SUPPORT_MESSAGES.none)).toBeInTheDocument()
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

    it('AC-12 · after a failure to close, the focus goes back to the button, to try again', async () => {
      // Arrange
      vi.mocked(platformTicketsApi.close).mockRejectedValue(OFFLINE)
      const { user } = await openTicket(OPEN_TICKET)
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      await screen.findByText(AUTH_MESSAGES.unexpected)
      await waitFor(() => expect(button('Fechar chamado')).toHaveFocus())
    })

    it('#128 · giving up closing gives the focus back to the button "Fechar chamado"', async () => {
      // Arrange
      const { user } = await openTicket(OPEN_TICKET)
      await user.click(button('Fechar chamado'))

      // Act
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Voltar' }))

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
