import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { SUPPORT_MESSAGES, todayInSaoPaulo } from '@favo/shared'
import type { SupportTicket } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { useCloseMyTicket, useReplyToTicket } from '@/hooks/mutations/useSupportTicketMutations'
import { useSupportTicketQuery, useSupportTicketsQuery } from '@/hooks/queries/useSupportTickets'
import { supportKeys } from '@/hooks/queryKeys'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { Conversation } from './Conversation'
import { countOfMessages, openedText } from './format'
import { OpenTicketLink } from './parts'
import { TicketsLayout, type ConversationProps } from './TicketsLayout'
import { TicketView } from './TicketView'

const PATH = '/support'

/** `/support` and `/support/:id`: her tickets, each one a history (SPEC-013, SPEC-024). */
export function SupportPage() {
  return (
    <TicketsLayout
      title="Suporte"
      about={SUPPORT_MESSAGES.about}
      action={<OpenTicketLink />}
      path={PATH}
      useList={useSupportTicketsQuery}
      search={{ placeholder: 'Assunto ou código', notFoundHint: SUPPORT_MESSAGES.notFoundAnyHint }}
      notFound={<Invitation title={SUPPORT_MESSAGES.askInstead} text={SUPPORT_MESSAGES.askInsteadHint} />}
      none={<Invitation title={SUPPORT_MESSAGES.none} text={SUPPORT_MESSAGES.noneHint} />}
      conversation={(props) => <MyConversation key={props.id} {...props} />}
    />
  )
}

function Invitation({ title, text }: Readonly<{ title: string; text: string }>) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl bg-canvas px-5 py-12 text-center">
      <p className="text-lg font-bold text-ink">{title}</p>
      <p className="max-w-md text-base text-body">{text}</p>
      <OpenTicketLink />
    </div>
  )
}

function MyConversation({ id, listPath, ...opening }: Readonly<ConversationProps>) {
  const queryClient = useQueryClient()
  const query = useSupportTicketQuery(id)
  const reply = useReplyToTicket(id)
  const close = useCloseMyTicket(id)
  const answered = (ticket: SupportTicket) => ticket.status === 'answered'
  return (
    <Conversation query={query} listPath={listPath}>
      {(ticket) => (
        <TicketView
          {...opening}
          ticket={ticket}
          path={PATH}
          opener="Você"
          about={
            <p className="text-base text-muted">
              {openedText(ticket, todayInSaoPaulo())}
              {ticket.status !== 'closed' && ` ${countOfMessages(ticket.messages.length)}`}
            </p>
          }
          waiting={ticket.status === 'open' ? SUPPORT_MESSAGES.waiting : undefined}
          composer={
            answered(ticket)
              ? { label: 'Sua resposta', hint: SUPPORT_MESSAGES.noPatientData, submitLabel: 'Enviar resposta', sent: SUPPORT_MESSAGES.replied }
              : {
                  label: 'Nova mensagem',
                  hint: SUPPORT_MESSAGES.noPatientData,
                  submitLabel: 'Enviar mensagem',
                  sent: SUPPORT_MESSAGES.added,
                  opensWith: 'Acrescentar mensagem',
                }
          }
          close={{ label: answered(ticket) ? 'Resolveu, fechar chamado' : 'Fechar chamado', effect: SUPPORT_MESSAGES.closeEffect, mutation: close }}
          send={reply}
          onChanged={(changed) => queryClient.setQueryData(supportKeys.detail(id), changed)}
          onOutdated={() => void query.refetch()}
        >
          <Ended code={ticket.code} />
        </TicketView>
      )}
    </Conversation>
  )
}

function Ended({ code }: Readonly<{ code: string }>) {
  const linked = useDrawerLink(`/support/new?linked=${code}`)
  return (
    <div className="space-y-4 rounded-xl bg-canvas p-5">
      <p className="text-base text-body">{SUPPORT_MESSAGES.ended}</p>
      <Link {...linked} className={buttonStyles()}>
        Abrir chamado vinculado
      </Link>
    </div>
  )
}
