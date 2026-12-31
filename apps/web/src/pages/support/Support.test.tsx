import { AUTH_MESSAGES, SUPPORT_MESSAGES } from '@favo/shared'
import type { SupportTicket } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ApiRequestError, supportTicketsApi } from '@/lib/api'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { renderAt } from '@/test/render'
import { wideScreen } from '@/test/wide-screen'
import { findToast } from '@/test/toast'
import { ANSWER, ANSWERED, CLOSED, OPEN, QUESTION, summary, ticketList } from './fixtures'
import { SupportRoutes } from './SupportRoutes'

function refused(status: number, message: string, fields?: Record<string, string>) {
  return new ApiRequestError(status, message, { message, ...(fields ? { fields } : {}) })
}

function open(path: string) {
  return renderAt(
    path,
    '*',
    <UnsavedChangesProvider>
      <SupportRoutes />
    </UnsavedChangesProvider>,
  )
}

async function openTicket(ticket: SupportTicket) {
  vi.mocked(supportTicketsApi.get).mockResolvedValue(ticket)
  const view = open('/support/t1')
  await screen.findByRole('heading', { name: ticket.subject })
  return view
}

const path = () => screen.getByTestId('path').textContent
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const button = (name: string) => screen.getByRole('button', { name })

// SPEC-013 · Open and follow support tickets
describe('support tickets', () => {
  beforeEach(() => {
    vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList())
    vi.spyOn(supportTicketsApi, 'get').mockResolvedValue(OPEN)
    vi.spyOn(supportTicketsApi, 'open').mockImplementation(async (input) => ({ ...OPEN, id: input.id }))
    vi.spyOn(supportTicketsApi, 'reply').mockResolvedValue({
      ...OPEN,
      messages: [QUESTION, ANSWER, { id: 'm3', author: 'user', text: 'Obrigada.', sentAt: '2026-12-17T12:00:00.000Z' }],
    })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('opening', () => {
    it('AC-1 · sends and opens the ticket with the message', async () => {
      // Arrange
      const { user } = open('/support/new')
      type('Assunto', 'Agenda não abre')
      type('Mensagem', QUESTION.text)

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Agenda não abre' })).toBeInTheDocument()
      expect(await findToast('Chamado enviado.')).toBeInTheDocument()
      expect(screen.getByText('Aberto')).toBeInTheDocument()
      const [input] = vi.mocked(supportTicketsApi.open).mock.calls[0]
      expect(input).toEqual({ id: expect.any(String), subject: 'Agenda não abre', message: QUESTION.text })
      expect(path()).toBe(`/support/${input.id}`)
    })

    it('AC-2 · the new ticket warns against data of patients before the message', () => {
      // Act
      open('/support/new')

      // Assert
      const warning = screen.getByText('Não inclua nomes nem dados de pacientes: a equipe da plataforma lê esta mensagem.')
      expect(warning.compareDocumentPosition(screen.getByLabelText('Mensagem'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(screen.getByLabelText('Mensagem')).toHaveAccessibleDescription(SUPPORT_MESSAGES.noPatientData)
    })

    it('AC-2 · the reply warns against data of patients before the message', async () => {
      // Act
      await openTicket(ANSWERED)

      // Assert
      const warning = screen.getByText(SUPPORT_MESSAGES.noPatientData)
      expect(warning.compareDocumentPosition(screen.getByLabelText('Sua resposta'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('AC-3 · shows the message of each field without sending', async () => {
      // Arrange
      const { user } = open('/support/new')
      type('Assunto', 'a'.repeat(121))

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.invalidData)).toBeInTheDocument()
      expect(screen.getByLabelText('Assunto')).toHaveAccessibleDescription(SUPPORT_MESSAGES.subjectLimit)
      expect(screen.getByLabelText('Mensagem')).toHaveAccessibleDescription(`${SUPPORT_MESSAGES.noPatientData} ${SUPPORT_MESSAGES.message}`)
      expect(screen.getByLabelText('Assunto')).toHaveValue('a'.repeat(121))
      expect(supportTicketsApi.open).not.toHaveBeenCalled()
    })

    it('AC-3 · shows under the reply the message the API answered for it', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.reply).mockRejectedValue(refused(400, AUTH_MESSAGES.invalidData, { message: SUPPORT_MESSAGES.messageLimit }))
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.invalidData)).toBeInTheDocument()
      expect(screen.getByLabelText('Sua resposta')).toHaveAccessibleDescription(`${SUPPORT_MESSAGES.noPatientData} ${SUPPORT_MESSAGES.messageLimit}`)
      expect(screen.getByLabelText('Sua resposta')).toHaveValue('Obrigada.')
    })

    it('AC-4 · sending again after a failure is the same ticket', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.open).mockRejectedValueOnce(OFFLINE)
      const { user } = open('/support/new')
      type('Assunto', 'Agenda não abre')
      type('Mensagem', QUESTION.text)
      await user.click(button('Enviar chamado'))
      await screen.findByText(AUTH_MESSAGES.unexpected)

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      await waitFor(() => expect(supportTicketsApi.open).toHaveBeenCalledTimes(2))
      const [[first], [second]] = vi.mocked(supportTicketsApi.open).mock.calls
      expect(second.id).toBe(first.id)
    })
  })

  describe('following', () => {
    it('AC-5 · lists each ticket with status and last message, linking to it', async () => {
      // Arrange
      wideScreen()
      const tickets = [
        summary('t2', { subject: 'Dúvida', status: 'answered', lastMessageAt: ANSWER.sentAt }),
        summary('t1'),
        summary('t3', { subject: 'Cadastro', status: 'closed' }),
      ]
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList(tickets))

      // Act
      open('/support')

      // Assert
      const first = await screen.findByRole('link', { name: /Dúvida/ })
      expect(first).toHaveAttribute('href', '/support/t2')
      expect(screen.getAllByRole('row').slice(1).map((row) => row.textContent)).toEqual([
        'DúvidaRespondidoÚltima mensagem em 16/12/2026 às 22:30',
        'Agenda não abreAbertoÚltima mensagem em 16/12/2026 às 09:05',
        'CadastroFechadoÚltima mensagem em 16/12/2026 às 09:05',
      ])
    })

    it('#148 · on the phone each ticket is a row that opens it, named by the subject, the status and the last message', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList([summary('t1')]))

      // Act
      open('/support')

      // Assert
      expect(await screen.findByRole('link', { name: 'Agenda não abre, Aberto, Última mensagem em 16/12/2026 às 09:05' })).toHaveAttribute('href', '/support/t1')
      expect(screen.getByRole('listitem')).toHaveTextContent('Última mensagem em 16/12/2026 às 09:05')
      expect(within(screen.getByRole('listitem')).getByText('Aberto')).toBeInTheDocument()
    })

    it('AC-6 · "Próxima" opens the next 10', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockImplementation(async ({ page }) => ticketList([summary(`t${page}`)], { total: 11, page }))
      const { user } = open('/support')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Próxima página' }))

      // Assert
      expect(await screen.findByText('2 de 2')).toBeInTheDocument()
      expect(path()).toBe('/support?page=2')
      expect(supportTicketsApi.list).toHaveBeenLastCalledWith({ page: 2, size: 10 })
    })

    it('AC-6 · "Anterior" goes back to the first 10', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockImplementation(async ({ page }) => ticketList([summary(`t${page}`)], { total: 11, page }))
      const { user } = open('/support?page=2')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Página anterior' }))

      // Assert
      expect(await screen.findByText('1 de 2')).toBeInTheDocument()
      expect(path()).toBe('/support')
    })

    it.each([
      ['a ticket', /Agenda não abre/],
      ['a new ticket', 'Abrir chamado'],
    ])('#144 · from %s, the link back opens the page and the size she was on', async (_, link) => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockImplementation(async ({ page, size }) => ticketList([summary('t1')], { total: 45, page, size }))
      const { user } = open('/support?page=2&size=20')
      await screen.findByRole('link', { name: /Agenda não abre/ })
      await user.click(screen.getByRole('link', { name: link }))

      // Act
      await user.click(await screen.findByRole('link', { name: 'Voltar para os chamados' }))

      // Assert
      expect(path()).toBe('/support?page=2&size=20')
      expect(await screen.findByText('21 a 40 de 45')).toBeInTheDocument()
    })

    it('#144 · from a ticket just sent, the link back keeps the size and opens the first page, where it is', async () => {
      // Arrange
      const { user } = open('/support/new?page=2&size=20')
      type('Assunto', 'Agenda não abre')
      type('Mensagem', QUESTION.text)
      await user.click(button('Enviar chamado'))
      await screen.findByRole('heading', { name: 'Agenda não abre' })

      // Act
      await user.click(screen.getByRole('link', { name: 'Voltar para os chamados' }))

      // Assert
      expect(path()).toBe('/support?size=20')
    })

    it('AC-6 · a page past the end shows the last one', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockImplementation(async ({ page }) => ticketList(page <= 2 ? [summary('t1')] : [], { total: 11, page }))

      // Act
      open('/support?page=9')

      // Assert
      expect(await screen.findByText('2 de 2')).toBeInTheDocument()
      expect(path()).toBe('/support?page=2')
    })

    it('AC-7 · without tickets, says so with the way to open one', async () => {
      // Act
      open('/support')

      // Assert
      expect(await screen.findByText('Nenhum chamado ainda.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Abrir chamado' })).toHaveAttribute('href', '/support/new')
    })

    it('AC-8 · shows every message with who wrote it, when, and its line breaks', async () => {
      // Act
      await openTicket(ANSWERED)

      // Assert
      const [question, answer] = screen.getAllByRole('article')
      expect(within(question).getByText('Você')).toBeInTheDocument()
      expect(within(question).getByText('16/12/2026 às 09:05')).toBeInTheDocument()
      expect(within(question).getByText(/Não abre/).textContent).toBe('Não abre.\n\nDesde ontem.')
      expect(within(answer).getByText('Equipe da plataforma')).toBeInTheDocument()
      expect(within(answer).getByText('16/12/2026 às 22:30')).toBeInTheDocument()
      expect(within(answer).getByText('Já corrigimos.')).toBeInTheDocument()
    })

    it('AC-9 · a reply shows in the ticket, which is open again', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText('Resposta enviada.')).toBeInTheDocument()
      expect(screen.getAllByRole('article')).toHaveLength(3)
      expect(screen.getByText('Obrigada.')).toBeInTheDocument()
      expect(screen.getByText('Aberto')).toBeInTheDocument()
      expect(supportTicketsApi.reply).toHaveBeenCalledExactlyOnceWith('t1', { message: 'Obrigada.' })
    })

    it('AC-10 · an open ticket waits for the answer, without a reply form', async () => {
      // Act
      await openTicket(OPEN)

      // Assert
      expect(screen.getByText('Aguardando a resposta da equipe.')).toBeInTheDocument()
      expect(screen.queryByLabelText('Sua resposta')).not.toBeInTheDocument()
    })

    it('AC-10 · a closed ticket leads to a new one, without a reply form', async () => {
      // Act
      await openTicket(CLOSED)

      // Assert
      expect(screen.getByText('Este chamado foi encerrado. Se precisar, abra outro.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Abrir chamado' })).toHaveAttribute('href', '/support/new')
      expect(screen.queryByLabelText('Sua resposta')).not.toBeInTheDocument()
    })

    it('AC-11 · a reply refused by the status keeps what was typed', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.reply).mockRejectedValue(refused(409, SUPPORT_MESSAGES.noReplyNow))
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText(SUPPORT_MESSAGES.noReplyNow)).toBeInTheDocument()
      expect(screen.getByLabelText('Sua resposta')).toHaveValue('Obrigada.')
    })
  })

  describe('leaving and failures', () => {
    it.each(['Assunto', 'Mensagem'])('AC-12 · a link asks before losing the %s of a new ticket', async (field) => {
      // Arrange
      const { user } = open('/support/new')
      type(field, 'Texto')

      // Act
      await user.click(screen.getByRole('link', { name: 'Voltar para os chamados' }))

      // Assert
      const dialog = screen.getByRole('alertdialog', { name: 'Sair sem enviar?' })
      expect(dialog).toHaveAccessibleDescription('O texto digitado será perdido.')
      expect(within(dialog).getByRole('button', { name: 'Sair sem enviar' })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Continuar escrevendo' })).toBeInTheDocument()
      expect(path()).toBe('/support/new')
    })

    it('AC-12 · a link asks before losing a reply', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Texto')

      // Act
      await user.click(screen.getByRole('link', { name: 'Voltar para os chamados' }))

      // Assert
      expect(screen.getByRole('alertdialog', { name: 'Sair sem enviar?' })).toBeInTheDocument()
    })

    it('AC-5 · a ticket stored after she left shows in the list', async () => {
      // Arrange
      let finish: (ticket: SupportTicket) => void = () => {}
      vi.mocked(supportTicketsApi.open).mockReturnValue(new Promise((resolve) => (finish = resolve)))
      const { user } = open('/support/new')
      type('Assunto', 'Agenda não abre')
      type('Mensagem', 'Texto')
      await user.click(button('Enviar chamado'))
      await user.click(screen.getByRole('link', { name: 'Voltar para os chamados' }))
      await user.click(button('Sair sem enviar'))
      await screen.findByText(SUPPORT_MESSAGES.none)
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList([summary('t1')]))

      // Act
      await act(async () => finish(OPEN))

      // Assert
      expect(await screen.findByRole('link', { name: /Agenda não abre/ })).toBeInTheDocument()
      expect(path()).toBe('/support')
    })

    it('AC-9 · the late answer to a reply does not take away another being typed', async () => {
      // Arrange
      let finish: (ticket: SupportTicket) => void = () => {}
      vi.mocked(supportTicketsApi.reply).mockReturnValue(new Promise((resolve) => (finish = resolve)))
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList([summary('t1', { status: 'answered' })]))
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Primeira')
      await user.click(button('Enviar resposta'))
      await user.click(screen.getByRole('link', { name: 'Voltar para os chamados' }))
      await user.click(button('Sair sem enviar'))
      await user.click(await screen.findByRole('link', { name: /Agenda não abre/ }))
      await screen.findByLabelText('Sua resposta')
      type('Sua resposta', 'Segunda')

      // Act
      await act(async () => {
        finish(OPEN)
        // The cache tells the screen a moment later
        await new Promise((resolve) => setTimeout(resolve, 50))
      })

      // Assert
      expect(screen.getByLabelText('Sua resposta')).toHaveValue('Segunda')
    })

    it('AC-12 · closing the tab asks for confirmation', () => {
      // Arrange
      open('/support/new')
      type('Mensagem', 'Texto')
      const closing = new Event('beforeunload', { cancelable: true })

      // Act
      act(() => void window.dispatchEvent(closing))

      // Assert
      expect(closing.defaultPrevented).toBe(true)
    })

    it.each(FAILURES)('AC-13 · %s while opening keeps what was typed', async (_, failure) => {
      // Arrange
      vi.mocked(supportTicketsApi.open).mockRejectedValue(failure)
      const { user } = open('/support/new')
      type('Assunto', 'Agenda não abre')
      type('Mensagem', 'Texto')

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Assunto')).toHaveValue('Agenda não abre')
      expect(screen.getByLabelText('Mensagem')).toHaveValue('Texto')
    })

    it('AC-13 · without a connection, the reply fails at once and keeps what was typed', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.reply).mockRejectedValue(OFFLINE)
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Texto')
      onlineManager.setOnline(false)

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Sua resposta')).toHaveValue('Texto')
    })

    it('AC-13 · the list that did not load can be tried again', async () => {
      // Arrange
      // Twice: a failure of the network is tried again once by itself
      vi.mocked(supportTicketsApi.list).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = open('/support')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByText(SUPPORT_MESSAGES.none)).toBeInTheDocument()
    })

    it('AC-13 · the ticket that did not load can be tried again', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.get).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = open('/support/t1')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByRole('heading', { name: 'Agenda não abre' })).toBeInTheDocument()
    })

    it('AC-1 · says that the ticket was sent even when it does not load afterwards', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.get).mockRejectedValue(OFFLINE)
      const { user } = open('/support/new')
      type('Assunto', 'Agenda não abre')
      type('Mensagem', 'Texto')

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(await findToast('Chamado enviado.')).toBeInTheDocument()
    })

    it('AC-14 · a ticket that is not hers says it was not found, with the way to the tickets', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.get).mockRejectedValue(refused(404, SUPPORT_MESSAGES.notFound))

      // Act
      open('/support/outro')

      // Assert
      expect(await screen.findByText('Chamado não encontrado.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ver chamados' })).toHaveAttribute('href', '/support')
    })
  })
})
