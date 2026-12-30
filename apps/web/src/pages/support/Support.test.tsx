import { AUTH_MESSAGES, SUPPORT_MESSAGES } from '@favo/shared'
import type { SupportTicket } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ApiRequestError, supportTicketsApi } from '@/lib/api'
import { FAILURES, OFFLINE } from '@/pages/schedule/test-support'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { WithDrawers } from '@/test/WithDrawers'
import { ANSWER, ANSWERED, CLOSED, OPEN, QUESTION, summary, ticketList } from './fixtures'
import { SupportRoutes } from './SupportRoutes'

/** 12:00 of 17/12/2026 in Brasília. */
const NOW = new Date('2026-12-17T15:00:00Z')

function refused(status: number, message: string, fields?: Record<string, string>) {
  return new ApiRequestError(status, message, { message, ...(fields ? { fields } : {}) })
}

function open(path: string) {
  return renderAt(
    path,
    '*',
    <UnsavedChangesProvider>
      <WithDrawers>
        <SupportRoutes />
      </WithDrawers>
    </UnsavedChangesProvider>,
  )
}

async function openTicket(ticket: SupportTicket) {
  vi.mocked(supportTicketsApi.get).mockResolvedValue(ticket)
  const view = open('/support/t1')
  await screen.findByRole('heading', { name: ticket.subject })
  return view
}

/** Each ticket by its id, with the id as its subject. */
function manyTickets(...ids: string[]) {
  vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList(ids.map((id) => summary(id, { subject: `Assunto ${id}` }))))
  vi.mocked(supportTicketsApi.get).mockImplementation(async (id) => ({ ...ANSWERED, id, subject: `Assunto ${id}` }))
}

const path = () => screen.getByTestId('path').textContent
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const button = (name: string) => screen.getByRole('button', { name })
const history = () => within(screen.getByRole('region', { name: 'Agenda não abre' })).getAllByRole('listitem').map((item) => item.textContent)
const dialog = () => within(screen.getByRole('alertdialog'))

describe('support tickets', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    vi.spyOn(supportTicketsApi, 'list').mockResolvedValue(ticketList([summary('t1')]))
    vi.spyOn(supportTicketsApi, 'get').mockResolvedValue(OPEN)
    vi.spyOn(supportTicketsApi, 'open').mockImplementation(async (input) => ({ ...OPEN, id: input.id }))
    vi.spyOn(supportTicketsApi, 'reply').mockImplementation(async (_, { id, message }) => ({
      ...OPEN,
      messages: [QUESTION, ANSWER, { id, author: 'user', text: message, sentAt: '2026-12-17T12:00:00.000Z' }],
    }))
    vi.spyOn(supportTicketsApi, 'close').mockResolvedValue(CLOSED)
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  // SPEC-024 · Follow support tickets as a history
  describe('finding', () => {
    it('AC-1 · lists the tickets by month, each with its code, last activity and status', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(
        ticketList([
          summary('t3', { code: 'CH-1045', subject: 'Dúvida', status: 'answered', lastActivityAt: '2026-12-17T11:40:00.000Z' }),
          summary('t2', { code: 'CH-1038' }),
          summary('t1', { code: 'CH-1012', subject: 'Cadastro', status: 'closed', lastActivityAt: '2025-11-12T12:00:00.000Z' }),
        ]),
      )

      // Act
      open('/support')

      // Assert
      const list = within(screen.getByRole('region', { name: 'Chamados' }))
      expect((await list.findAllByRole('link')).map((link) => link.textContent)).toEqual([
        'DúvidaCH-1045 · Hoje, 08:40Respondido',
        'Agenda não abreCH-1038 · 16/12, 09:05Aberto',
        'CadastroCH-1012 · 12/11/2025, 09:00Fechado',
      ])
      expect(list.getAllByRole('heading').map((heading) => heading.textContent)).toEqual(['Dezembro de 2026', 'Novembro de 2025'])
      expect(screen.getByRole('heading', { name: 'Suporte' })).toBeInTheDocument()
      expect(screen.getByText('Não inclua dados de pacientes nos chamados.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Abrir chamado' })).toHaveAttribute('href', '/support/new')
    })

    it('AC-1 · on the computer too, the pages are in the form of the phone', async () => {
      // Arrange
      wideScreen()
      vi.mocked(supportTicketsApi.list).mockImplementation(async ({ page }) => ticketList([summary(`t${page}`)], { total: 11, page }))
      const { user } = open('/support')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Próxima página' }))

      // Assert
      expect(await screen.findByText('2 de 2')).toBeInTheDocument()
      expect(screen.queryByText('Itens por página')).not.toBeInTheDocument()
      expect(path()).toBe('/support?page=2')
    })

    it('a page past the end shows the last one', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockImplementation(async ({ page }) => ticketList(page <= 2 ? [summary('t1')] : [], { total: 11, page }))

      // Act
      open('/support?page=9')

      // Assert
      expect(await screen.findByText('2 de 2')).toBeInTheDocument()
      expect(path()).toBe('/support?page=2')
    })

    it('AC-2 · searches once she stops typing, from the first page, and says how many were found', async () => {
      // Arrange
      const { user } = open('/support?page=2')
      await screen.findByRole('link', { name: /Agenda/ })

      // Act
      await user.type(screen.getByLabelText('Buscar nos chamados'), 'agenda')

      // Assert
      expect(await screen.findByText('1 chamado encontrado', { selector: 'output' })).toBeInTheDocument()
      expect(path()).toBe('/support?search=agenda')
      expect(vi.mocked(supportTicketsApi.list).mock.calls.map(([query]) => query.search)).not.toContain('agend')
    })

    it('AC-2 · "Limpar busca" lists all of them again and gives the focus to the search', async () => {
      // Arrange
      const { user } = open('/support?search=agenda')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Limpar busca' }))

      // Assert
      expect(path()).toBe('/support')
      expect(screen.getByLabelText('Buscar nos chamados')).toHaveValue('')
      expect(screen.getByLabelText('Buscar nos chamados')).toHaveFocus()
    })

    it('AC-3 · "Situação" lists only the ones with it', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList([summary('t1'), summary('t2')]))
      const { user } = open('/support')
      await screen.findAllByRole('link', { name: /Agenda/ })

      // Act
      await choose(user, 'Situação', 'Fechado')

      // Assert
      expect(await screen.findByText('2 chamados encontrados')).toBeInTheDocument()
      expect(button('Limpar filtro')).toBeInTheDocument()
      expect(path()).toBe('/support?status=closed')
      expect(supportTicketsApi.list).toHaveBeenLastCalledWith({ search: '', status: 'closed', page: 1, size: 10 })
    })

    it('AC-3 · an unknown status in the address shows all of them', async () => {
      // Act
      open('/support?status=pending')

      // Assert
      await screen.findByRole('link', { name: /Agenda/ })
      expect(supportTicketsApi.list).toHaveBeenLastCalledWith({ search: '', status: undefined, page: 1, size: 10 })
      expect(screen.getByLabelText('Situação')).toHaveTextContent('Todas')
    })

    it('AC-4 · nothing found: says so in the list and offers a new ticket in the place of the conversation', async () => {
      // Arrange
      wideScreen()
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList())

      // Act
      open('/support?search=nada')

      // Assert
      expect(await screen.findByText('Nenhum chamado encontrado')).toBeInTheDocument()
      expect(screen.getByText('Confira a palavra ou o código. A busca olha o assunto e o código do chamado.')).toBeInTheDocument()
      expect(button('Limpar busca')).toBeInTheDocument()
      expect(screen.getByText('Não achou o que procurava?')).toBeInTheDocument()
      expect(screen.getByText('Abra um chamado e a equipe responde por aqui.')).toBeInTheDocument()
    })

    it('AC-4 · a search that finds nothing keeps what was typed in the conversation', async () => {
      // Arrange
      wideScreen()
      vi.mocked(supportTicketsApi.list).mockImplementation(async ({ search }) => ticketList(search ? [] : [summary('t1')]))
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')
      type('Buscar nos chamados', 'nada')
      await screen.findByText('Nenhum chamado encontrado')

      // Act
      await user.click(button('Limpar busca'))

      // Assert
      await waitFor(() => expect(screen.getByLabelText('Sua resposta')).toBeVisible())
      expect(screen.getByLabelText('Sua resposta')).toHaveValue('Obrigada.')
    })

    it('AC-5 · without any ticket, only says so, with one way to open the first', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList())

      // Act
      open('/support')

      // Assert
      expect(await screen.findByText('Nenhum chamado ainda')).toBeInTheDocument()
      expect(screen.getByText('Teve um problema ou uma dúvida? Abra um chamado e a equipe do Favo responde por aqui.')).toBeInTheDocument()
      expect(screen.getAllByRole('link', { name: 'Abrir chamado' })).toHaveLength(1)
      expect(screen.queryByLabelText('Buscar nos chamados')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Situação')).not.toBeInTheDocument()
    })
  })

  describe('list and conversation', () => {
    it('AC-6 · replying to the only ticket of a filter, which leaves the list, keeps the conversation', async () => {
      // Arrange
      wideScreen()
      vi.mocked(supportTicketsApi.get).mockResolvedValue(ANSWERED)
      vi.mocked(supportTicketsApi.list).mockResolvedValueOnce(ticketList([summary('t1', { status: 'answered' })])).mockResolvedValue(ticketList())
      const { user } = open('/support?status=answered')
      await screen.findByLabelText('Sua resposta')
      type('Sua resposta', 'Obrigada.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText('Nenhum chamado encontrado')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Agenda não abre' })).toBeVisible()
      expect(screen.queryByText(SUPPORT_MESSAGES.askInstead)).not.toBeInTheDocument()
    })

    it('AC-7 · back on the phone, the focus goes to the ticket she left', async () => {
      // Arrange
      manyTickets('t1', 't2')
      const { user } = open('/support')
      await user.click(await screen.findByRole('link', { name: /Assunto t2/ }))

      // Act
      await user.click(await screen.findByRole('link', { name: 'Suporte' }))

      // Assert
      await waitFor(() => expect(screen.getByRole('link', { name: /Assunto t2/ })).toHaveFocus())
    })

    it('AC-6 · on the computer, opens with the first ticket of the list', async () => {
      // Arrange
      wideScreen()
      manyTickets('t2', 't1')

      // Act
      open('/support')

      // Assert
      expect(await screen.findByRole('region', { name: 'Assunto t2' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Assunto t2/ })).toHaveAttribute('aria-current', 'true')
      expect(screen.getByRole('link', { name: /Assunto t1/ })).not.toHaveAttribute('aria-current')
    })

    it('AC-6 · choosing another changes the conversation, takes the focus to it and does not load the list again', async () => {
      // Arrange
      wideScreen()
      manyTickets('t2', 't1')
      const { user } = open('/support')
      await screen.findByRole('region', { name: 'Assunto t2' })
      const loads = vi.mocked(supportTicketsApi.list).mock.calls.length

      // Act
      await user.click(screen.getByRole('link', { name: /Assunto t1/ }))

      // Assert
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Assunto t1' })).toHaveFocus())
      expect(path()).toBe('/support/t1')
      expect(supportTicketsApi.list).toHaveBeenCalledTimes(loads)
    })

    it('AC-6 · the list loaded again in another order does not change the conversation', async () => {
      // Arrange
      wideScreen()
      manyTickets('t2', 't1')
      const { queryClient } = open('/support')
      await screen.findByRole('region', { name: 'Assunto t2' })
      manyTickets('t1', 't2')

      // Act
      await act(() => queryClient.invalidateQueries({ queryKey: ['support-tickets', 'list'] }))

      // Assert
      await waitFor(() => expect(screen.getAllByRole('link', { name: /Assunto/ })[0]).toHaveTextContent('Assunto t1'))
      expect(screen.getByRole('region', { name: 'Assunto t2' })).toBeInTheDocument()
    })

    it('AC-6 · writing in the first ticket puts it in the address, so a search does not take it away', async () => {
      // Arrange
      wideScreen()
      manyTickets('t2', 't1')
      open('/support')
      await screen.findByLabelText('Sua resposta')

      // Act
      type('Sua resposta', 'Obrigada.')

      // Assert
      await waitFor(() => expect(path()).toBe('/support/t2'))
      expect(screen.getByLabelText('Sua resposta')).toHaveValue('Obrigada.')
    })

    it('AC-7 · on the phone, "Suporte" goes back to the list as it was left', async () => {
      // Arrange
      const { user } = open('/support?search=agenda&status=open')
      await user.click(await screen.findByRole('link', { name: /Agenda/ }))
      await screen.findByRole('heading', { name: 'Agenda não abre' })
      expect(screen.queryByRole('region', { name: 'Chamados' })).not.toBeInTheDocument()

      // Act
      await user.click(screen.getByRole('link', { name: 'Suporte' }))

      // Assert
      expect(path()).toBe('/support?search=agenda&status=open')
      expect(screen.getByLabelText('Buscar nos chamados')).toHaveValue('agenda')
    })

    it.each([
      ['open', OPEN, 'Aberto em 16/12/2026. 1 mensagem.'],
      ['opened today', { ...ANSWERED, openedAt: '2026-12-17T12:00:00.000Z' }, 'Aberto hoje. 2 mensagens.'],
      ['closed on another day', CLOSED, 'Aberto em 16/12/2026, fechado em 17/12/2026.'],
      ['closed on the same day', { ...CLOSED, closedAt: ANSWER.sentAt }, 'Aberto e fechado em 16/12/2026.'],
      ['closed before the history existed', { ...CLOSED, closedAt: null }, 'Aberto em 16/12/2026. Fechado.'],
    ])('AC-8 · the top of a ticket %s', async (_, ticket, text) => {
      // Act
      await openTicket(ticket)

      // Assert
      expect(screen.getByText(text)).toBeInTheDocument()
      expect(screen.getByText('CH-1038')).toBeInTheDocument()
    })

    it('AC-9 · tells what happened, the oldest first, with the day before the first item of each following one', async () => {
      // Act
      await openTicket({ ...ANSWERED, status: 'open', messages: [QUESTION, ANSWER, { ...QUESTION, id: 'm3', text: 'Voltou.', sentAt: '2026-12-17T12:00:00.000Z' }] })

      // Assert
      expect(history()).toEqual([
        'Você abriu o chamado16/12/2026, 09:05',
        'Você16/12/2026, 09:05Não abre.\n\nDesde ontem.',
        'Suporte Favo16/12/2026, 22:30Já corrigimos.',
        'Hoje, 17 de dezembroVocê17/12/2026, 09:00Voltou.',
        'Aguardando a resposta da equipe',
      ])
    })

    it('AC-33 · the history is an ordered list in the region of the ticket, beside the one of the list', async () => {
      // Arrange
      wideScreen()

      // Act
      await openTicket(ANSWERED)

      // Assert
      const conversation = within(screen.getByRole('region', { name: 'Agenda não abre' }))
      expect(conversation.getByRole('list').tagName).toBe('OL')
      expect(screen.getByRole('region', { name: 'Chamados' })).toBeInTheDocument()
    })

    it('AC-10 · copies the code', async () => {
      // Arrange
      const { user } = await openTicket(OPEN)

      // Act
      await user.click(button('Copiar código'))

      // Assert
      expect(await findToast('Código copiado.')).toBeInTheDocument()
      expect(await navigator.clipboard.readText()).toBe('CH-1038')
    })

    it('AC-10 · says when the browser refuses to copy', async () => {
      // Arrange
      const { user } = await openTicket(OPEN)
      vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))

      // Act
      await user.click(button('Copiar código'))

      // Assert
      expect(await screen.findByText('Não foi possível copiar. Selecione o código e copie.')).toBeInTheDocument()
    })
  })

  describe('writing and closing', () => {
    it('AC-11 · a reply enters the history, and the ticket is open again', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await findToast('Resposta enviada.')).toBeInTheDocument()
      expect(screen.getByText('Obrigada.')).toBeInTheDocument()
      expect(screen.getByText('Aberto')).toBeInTheDocument()
      expect(supportTicketsApi.reply).toHaveBeenCalledExactlyOnceWith('t1', { id: expect.any(String), message: 'Obrigada.' })
    })

    it('AC-12 · "Acrescentar mensagem" opens the field with the focus and the warning', async () => {
      // Arrange
      const { user } = await openTicket(OPEN)

      // Act
      await user.click(button('Acrescentar mensagem'))

      // Assert
      expect(screen.getByLabelText('Nova mensagem')).toHaveFocus()
      expect(screen.getByLabelText('Nova mensagem')).toHaveAccessibleDescription('Não inclua nomes nem dados de pacientes.')
      expect(button('Enviar mensagem')).toBeInTheDocument()
    })

    it('AC-12 · a message sent while waiting enters the history, and the field closes', async () => {
      // Arrange
      const { user } = await openTicket(OPEN)
      await user.click(button('Acrescentar mensagem'))
      type('Nova mensagem', 'No Chrome também.')

      // Act
      await user.click(button('Enviar mensagem'))

      // Assert
      expect(await findToast('Mensagem enviada.')).toBeInTheDocument()
      expect(screen.getByText('No Chrome também.')).toBeInTheDocument()
      expect(screen.queryByLabelText('Nova mensagem')).not.toBeInTheDocument()
      expect(button('Acrescentar mensagem')).toBeInTheDocument()
    })

    it('AC-12 · leaving the message gives the focus to the title, and staying gives it back', async () => {
      // Arrange
      const { user } = await openTicket(OPEN)
      await user.click(button('Acrescentar mensagem'))
      type('Nova mensagem', 'Texto')
      await user.click(button('Cancelar'))
      await user.click(dialog().getByRole('button', { name: 'Continuar escrevendo' }))
      await waitFor(() => expect(button('Cancelar')).toHaveFocus())
      await user.click(button('Cancelar'))

      // Act
      await user.click(dialog().getByRole('button', { name: 'Sair sem enviar' }))

      // Assert
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Agenda não abre' })).toHaveFocus())
    })

    it('AC-12 · "Cancelar" asks before losing what was typed', async () => {
      // Arrange
      const { user } = await openTicket(OPEN)
      await user.click(button('Acrescentar mensagem'))
      type('Nova mensagem', 'Texto')
      await user.click(button('Cancelar'))

      // Act
      await user.click(dialog().getByRole('button', { name: 'Sair sem enviar' }))

      // Assert
      expect(button('Acrescentar mensagem')).toBeInTheDocument()
      expect(supportTicketsApi.reply).not.toHaveBeenCalled()
    })

    it('AC-13 · sending again after a failure is the same message', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.reply).mockRejectedValueOnce(OFFLINE)
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')
      await user.click(button('Enviar resposta'))
      await screen.findByText(AUTH_MESSAGES.unexpected)

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      await waitFor(() => expect(supportTicketsApi.reply).toHaveBeenCalledTimes(2))
      const [[, first], [, second]] = vi.mocked(supportTicketsApi.reply).mock.calls
      expect(second.id).toBe(first.id)
    })

    it('AC-30 · a reply that failed gives the focus back to the field', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.reply).mockRejectedValueOnce(OFFLINE)
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      await waitFor(() => expect(screen.getByLabelText('Sua resposta')).toHaveFocus())
      expect(screen.getByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    })

    it('AC-13 · another message, after one was sent, has another id', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.reply).mockResolvedValue(ANSWERED)
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Primeira')
      await user.click(button('Enviar resposta'))
      await waitFor(() => expect(screen.getByLabelText('Sua resposta')).toHaveValue(''))
      type('Sua resposta', 'Segunda')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      await waitFor(() => expect(supportTicketsApi.reply).toHaveBeenCalledTimes(2))
      const [[, first], [, second]] = vi.mocked(supportTicketsApi.reply).mock.calls
      expect(second.id).not.toBe(first.id)
    })

    it.each([
      ['answered', ANSWERED, 'Resolveu, fechar chamado'],
      ['open', OPEN, 'Fechar chamado'],
    ])('AC-14 · closing an %s ticket asks first, saying what happens', async (_, ticket, label) => {
      // Arrange
      const { user } = await openTicket(ticket)

      // Act
      await user.click(button(label))

      // Assert
      expect(screen.getByRole('alertdialog', { name: 'Fechar este chamado?' })).toHaveAccessibleDescription(
        'Ele não poderá ser reaberto. A conversa continua no histórico e você pode vincular um chamado novo a este.',
      )
      expect(dialog().getByRole('button', { name: 'Voltar' })).toBeInTheDocument()
      expect(supportTicketsApi.close).not.toHaveBeenCalled()
    })

    it('AC-14 · the question says that what was typed will be lost', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Texto')

      // Act
      await user.click(button('Resolveu, fechar chamado'))

      // Assert
      expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription(`${SUPPORT_MESSAGES.closeEffect} O texto digitado será perdido.`)
    })

    it('AC-14 · once confirmed, the ticket ends, with the way to one linked to it', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED)
      await user.click(button('Resolveu, fechar chamado'))

      // Act
      await user.click(dialog().getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      expect(await findToast('Chamado fechado.')).toBeInTheDocument()
      expect(supportTicketsApi.close).toHaveBeenCalledExactlyOnceWith('t1', { lastMessageId: ANSWER.id })
      expect(history().pop()).toBe('Hoje, 17 de dezembroVocê fechou o chamado17/12/2026, 08:15')
      expect(screen.getByText(SUPPORT_MESSAGES.ended)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Abrir chamado vinculado' })).toHaveAttribute('href', '/support/new?linked=CH-1038')
      expect(screen.queryByLabelText('Sua resposta')).not.toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Agenda não abre' })).toHaveFocus())
    })

    it('AC-15 · an answer that arrived meanwhile keeps the ticket open and what was typed', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.close).mockRejectedValue(refused(409, SUPPORT_MESSAGES.newMessage))
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Texto')
      await user.click(button('Resolveu, fechar chamado'))
      // Sent by her from another tab
      vi.mocked(supportTicketsApi.get).mockResolvedValue({ ...ANSWERED, status: 'open', messages: [QUESTION, ANSWER, { ...QUESTION, id: 'm3', text: 'Voltou.' }] })

      // Act
      await user.click(dialog().getByRole('button', { name: 'Fechar chamado' }))

      // Assert
      expect(await screen.findByText('Voltou.')).toBeInTheDocument()
      expect(screen.getByText(SUPPORT_MESSAGES.newMessage)).toBeInTheDocument()
      expect(screen.getByLabelText('Nova mensagem')).toHaveValue('Texto')
    })

    it('AC-16 · closed by the platform, without a known date', async () => {
      // Act
      await openTicket({ ...CLOSED, closedAt: null, closedBy: 'platform' })

      // Assert
      expect(history().pop()).toBe('A equipe fechou o chamado')
    })

    it('AC-16 · a reply refused by the status keeps what was typed', async () => {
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

    it('SPEC-013 AC-3 · shows under the reply the message the API answered for it', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.reply).mockRejectedValue(refused(400, AUTH_MESSAGES.invalidData, { message: SUPPORT_MESSAGES.messageLimit }))
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Obrigada.')

      // Act
      await user.click(button('Enviar resposta'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.invalidData)).toBeInTheDocument()
      expect(screen.getByLabelText('Sua resposta')).toHaveAccessibleDescription(SUPPORT_MESSAGES.messageLimit)
    })
  })

  describe('opening and linking', () => {
    it('AC-17 · sends and opens the ticket', async () => {
      // Arrange
      const { user } = open('/support/new')
      type('Assunto', 'Agenda não abre')
      type('Mensagem', QUESTION.text)

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Agenda não abre' })).toBeInTheDocument()
      expect(await findToast('Chamado enviado.')).toBeInTheDocument()
      const [input] = vi.mocked(supportTicketsApi.open).mock.calls[0]
      expect(input).toEqual({ id: expect.any(String), subject: 'Agenda não abre', message: QUESTION.text, linkedCode: null })
      expect(path()).toBe(`/support/${input.id}`)
    })

    it('AC-17 · each field has its hint, and what is wrong with it', async () => {
      // Arrange
      const { user } = open('/support/new')
      expect(screen.getByLabelText('Mensagem')).toHaveAccessibleDescription('Não inclua nomes nem dados de pacientes.')
      expect(screen.getByLabelText('Código de um chamado anterior')).toHaveAccessibleDescription('Opcional. Vincula a um chamado seu já fechado. Ex.: CH-1038')
      type('Assunto', 'a'.repeat(121))

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.invalidData)).toBeInTheDocument()
      expect(screen.getByLabelText('Assunto')).toHaveAccessibleDescription(SUPPORT_MESSAGES.subjectLimit)
      expect(screen.getByLabelText('Mensagem')).toHaveAccessibleDescription(SUPPORT_MESSAGES.message)
      expect(supportTicketsApi.open).not.toHaveBeenCalled()
    })

    it.each(['Assunto', 'Mensagem', 'Código de um chamado anterior'])('AC-17 · "Cancelar" asks before losing the field "%s"', async (field) => {
      // Arrange
      const { user } = open('/support/new')
      type(field, 'Texto')

      // Act
      await user.click(button('Cancelar'))

      // Assert
      const question = screen.getByRole('alertdialog', { name: 'Sair sem enviar?' })
      expect(question).toHaveAccessibleDescription('O texto digitado será perdido.')
      expect(within(question).getByRole('button', { name: 'Continuar escrevendo' })).toBeInTheDocument()
      expect(path()).toBe('/support/new')
    })

    it('SPEC-013 AC-4 · sending again after a failure is the same ticket', async () => {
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

    it('AC-18 · from a closed ticket, opens linked to it', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList([CLOSED]))
      const { user } = await openTicket(CLOSED)

      // Act
      await user.click(screen.getByRole('link', { name: 'Abrir chamado vinculado' }))

      // Assert
      const linked = within(await screen.findByRole('group', { name: 'Código de um chamado anterior' }))
      expect(linked.getByText('CH-1038')).toBeInTheDocument()
      expect(linked.getByText('Agenda não abre')).toBeInTheDocument()
      expect(linked.getByText('Fechado em 17/12/2026')).toBeInTheDocument()
      expect(supportTicketsApi.list).toHaveBeenCalledWith({ search: 'CH-1038', status: 'closed', page: 1, size: 10 })
    })

    it('AC-18 · a code typed gives place to its ticket, and "Remover" empties the field', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList([{ ...CLOSED, closedAt: null }]))
      const { user } = open('/support/new')
      await user.type(screen.getByLabelText('Código de um chamado anterior'), '1038')
      const remove = await screen.findByRole('button', { name: 'Remover' })
      expect(remove).toHaveFocus()
      expect(screen.getByText('Fechado', { selector: 'fieldset p' })).toBeInTheDocument()

      // Act
      await user.click(remove)

      // Assert
      expect(screen.getByLabelText('Código de um chamado anterior')).toHaveValue('')
      expect(screen.getByLabelText('Código de um chamado anterior')).toHaveFocus()
    })

    it('AC-18 · the ticket found does not take the focus from the field she went on to', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList([summary('t1', { status: 'closed' })]))
      const { user } = open('/support/new')
      await user.type(await screen.findByLabelText('Código de um chamado anterior'), 'CH-1038')

      // Act
      await user.click(screen.getByLabelText('Mensagem'))

      // Assert
      expect(await screen.findByRole('button', { name: 'Remover' })).toBeInTheDocument()
      expect(screen.getByLabelText('Mensagem')).toHaveFocus()
    })

    it('SPEC-013 AC-12 · a ticket sent over a reply being typed goes back to it', async () => {
      // Arrange
      wideScreen()
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Ainda não terminei')
      await user.click(screen.getByRole('link', { name: 'Abrir chamado' }))
      type('Assunto', 'Outro')
      type('Mensagem', 'Outro problema')

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      expect(await findToast('Chamado enviado.')).toBeInTheDocument()
      await waitFor(() => expect(path()).toBe('/support/t1'))
      expect(screen.getByLabelText('Sua resposta')).toHaveValue('Ainda não terminei')
    })

    it('AC-18 · a code that could not be read stays typed, and goes with the ticket', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockRejectedValue(OFFLINE)
      const { user } = open('/support/new?linked=CH-1038')
      type('Assunto', 'Agenda')
      type('Mensagem', 'Texto')

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      await waitFor(() => expect(supportTicketsApi.open).toHaveBeenCalledWith(expect.objectContaining({ linkedCode: 'CH-1038' })))
    })

    it('AC-19 · says when no closed ticket of hers has the code', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockResolvedValue(ticketList())
      open('/support/new')

      // Act
      type('Código de um chamado anterior', 'ch-9999')

      // Assert
      await waitFor(() =>
        expect(screen.getByLabelText('Código de um chamado anterior')).toHaveAccessibleDescription('Nenhum chamado seu, já fechado, tem este código. Confira.'),
      )
    })

    it('AC-19 · shows under the code what the API answered for it', async () => {
      // Arrange
      vi.mocked(supportTicketsApi.list).mockRejectedValue(OFFLINE)
      vi.mocked(supportTicketsApi.open).mockRejectedValue(refused(400, AUTH_MESSAGES.invalidData, { linkedCode: SUPPORT_MESSAGES.linkedCode }))
      const { user } = open('/support/new?linked=CH-1038')
      type('Assunto', 'Agenda')
      type('Mensagem', 'Texto')

      // Act
      await user.click(button('Enviar chamado'))

      // Assert
      await waitFor(() => expect(screen.getByLabelText('Código de um chamado anterior')).toHaveAccessibleDescription(SUPPORT_MESSAGES.linkedCode))
      expect(screen.getByLabelText('Mensagem')).toHaveValue('Texto')
    })

    it('AC-20 · the new ticket leads to the old one', async () => {
      // Arrange
      const old = { id: 't9', code: 'CH-1012', subject: 'Erro ao imprimir a anamnese' }

      // Act
      await openTicket({ ...OPEN, linkedTo: old })

      // Assert
      expect(history()[1]).toBe('Vinculado ao CH-1012: Erro ao imprimir a anamneseVer conversa')
      expect(screen.getByRole('link', { name: 'Ver conversa' })).toHaveAttribute('href', '/support/t9')
    })

    it('AC-20 · the old ticket leads to each one that continues it, after its closing', async () => {
      // Arrange
      const next = [
        { id: 't8', code: 'CH-1046', subject: 'Impressão' },
        { id: 't9', code: 'CH-1047', subject: 'De novo' },
      ]

      // Act
      await openTicket({ ...CLOSED, continuedIn: next })

      // Assert
      expect(history().slice(-2)).toEqual([
        'Este chamado continuou no CH-1046: Impressão.Ver o chamado novo',
        'Este chamado continuou no CH-1047: De novo.Ver o chamado novo',
      ])
      expect(screen.getAllByRole('link', { name: 'Ver o chamado novo' })[1]).toHaveAttribute('href', '/support/t9')
    })
  })

  describe('leaving and failures', () => {
    it('SPEC-013 AC-12 · a link asks before losing a reply', async () => {
      // Arrange
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Texto')

      // Act
      await user.click(screen.getByRole('link', { name: 'Suporte' }))

      // Assert
      expect(screen.getByRole('alertdialog', { name: 'Sair sem enviar?' })).toBeInTheDocument()
    })

    it('SPEC-013 AC-12 · closing the tab asks for confirmation', () => {
      // Arrange
      open('/support/new')
      type('Mensagem', 'Texto')
      const closing = new Event('beforeunload', { cancelable: true })

      // Act
      act(() => void window.dispatchEvent(closing))

      // Assert
      expect(closing.defaultPrevented).toBe(true)
    })

    it('SPEC-013 AC-9 · the late answer to a reply does not take away another being typed', async () => {
      // Arrange
      let finish: (ticket: SupportTicket) => void = () => {}
      vi.mocked(supportTicketsApi.reply).mockReturnValue(new Promise((resolve) => (finish = resolve)))
      const { user } = await openTicket(ANSWERED)
      type('Sua resposta', 'Primeira')
      await user.click(button('Enviar resposta'))
      await user.click(screen.getByRole('link', { name: 'Suporte' }))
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

    it.each(FAILURES)('AC-30 · %s while opening keeps what was typed', async (_, failure) => {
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

    it('AC-30 · while it loads, neither the list nor the conversation says there is nothing', () => {
      // Arrange
      wideScreen()
      vi.mocked(supportTicketsApi.list).mockReturnValue(new Promise(() => {}))
      vi.mocked(supportTicketsApi.get).mockReturnValue(new Promise(() => {}))

      // Act
      open('/support/t1')

      // Assert
      expect(screen.getAllByText('Carregando...')).toHaveLength(2)
      expect(screen.queryByText(SUPPORT_MESSAGES.none)).not.toBeInTheDocument()
    })

    it('AC-30 · without a connection, the reply fails at once and keeps what was typed', async () => {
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

    it('AC-30 · the list that failed can be tried again, beside the conversation', async () => {
      // Arrange
      wideScreen()
      // Twice: a failure of the network is tried again once by itself
      vi.mocked(supportTicketsApi.list).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = await openTicket(ANSWERED)
      const retry = await within(screen.getByRole('region', { name: 'Chamados' })).findByRole('button', { name: 'Tentar novamente' })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByRole('link', { name: /Agenda não abre/ })).toBeInTheDocument()
      expect(screen.getByLabelText('Sua resposta')).toBeInTheDocument()
    })

    it('AC-30 · the conversation that failed can be tried again, beside the list', async () => {
      // Arrange
      wideScreen()
      vi.mocked(supportTicketsApi.get).mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE)
      const { user } = open('/support/t1')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
      expect(screen.getByRole('link', { name: /Agenda não abre/ })).toBeInTheDocument()

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByRole('heading', { name: 'Agenda não abre' })).toBeInTheDocument()
    })

    it('AC-27 · a ticket that is not hers says it was not found, beside the list', async () => {
      // Arrange
      wideScreen()
      vi.mocked(supportTicketsApi.get).mockRejectedValue(refused(404, SUPPORT_MESSAGES.notFound))

      // Act
      open('/support/outro')

      // Assert
      expect(await screen.findByText('Chamado não encontrado.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ver chamados' })).toHaveAttribute('href', '/support')
      expect(await screen.findByRole('link', { name: /Agenda não abre/ })).toBeInTheDocument()
    })
  })
})
