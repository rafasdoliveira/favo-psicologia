import { useQueryClient } from '@tanstack/react-query'
import { PLATFORM_TICKET_MESSAGES, SUPPORT_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { PlatformTicket } from '@favo/shared'
import { useAnswerTicket, useCloseTicket } from '@/hooks/mutations/usePlatformTicketMutations'
import { usePlatformTicketQuery, usePlatformTicketsQuery } from '@/hooks/queries/usePlatformTickets'
import { platformTicketKeys } from '@/hooks/queryKeys'
import { Conversation } from '@/pages/support/Conversation'
import { openedText } from '@/pages/support/format'
import { TicketsLayout, type ConversationProps } from '@/pages/support/TicketsLayout'
import { TicketView } from '@/pages/support/TicketView'

const PATH = '/admin/tickets'

/** `/admin/tickets` and `/admin/tickets/:id`: the tickets of every account, to read, answer and close (SPEC-015, SPEC-024). */
export function PlatformTicketsPage() {
  return (
    <TicketsLayout
      title="Chamados"
      path={PATH}
      useList={usePlatformTicketsQuery}
      search={{ placeholder: 'Assunto, código ou conta', notFoundHint: PLATFORM_TICKET_MESSAGES.notFoundAnyHint }}
      none={<p className="text-base text-muted">{SUPPORT_MESSAGES.none}</p>}
      conversation={(props) => <PlatformConversation key={props.id} {...props} />}
    />
  )
}

function PlatformConversation({ id, listPath, ...opening }: Readonly<ConversationProps>) {
  const queryClient = useQueryClient()
  const query = usePlatformTicketQuery(id)
  const answer = useAnswerTicket(id)
  const close = useCloseTicket(id)
  return (
    <Conversation query={query} listPath={listPath}>
      {(ticket) => (
        <TicketView
          {...opening}
          ticket={ticket}
          path={PATH}
          opener={ticket.openedBy.name}
          about={
            <div className="text-base text-muted [overflow-wrap:anywhere]">
              <p>
                {ticket.accountName}. {openedText(ticket, todayInSaoPaulo())}
              </p>
              <p>{ticket.openedBy.email}</p>
            </div>
          }
          waiting={waitingFor(ticket)}
          composer={ticket.status === 'open' ? { label: 'Resposta', submitLabel: 'Enviar resposta', sent: SUPPORT_MESSAGES.replied } : undefined}
          close={{ label: 'Fechar chamado', effect: PLATFORM_TICKET_MESSAGES.closeEffect, mutation: close }}
          send={answer}
          onChanged={(changed) => queryClient.setQueryData(platformTicketKeys.detail(id), changed)}
          onOutdated={() => void query.refetch()}
        />
      )}
    </Conversation>
  )
}

function waitingFor({ status, openedBy }: PlatformTicket) {
  if (status === 'open') return PLATFORM_TICKET_MESSAGES.waiting
  return status === 'answered' ? PLATFORM_TICKET_MESSAGES.waitingFor(openedBy.name) : undefined
}
