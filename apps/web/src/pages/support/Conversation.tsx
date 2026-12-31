import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { SUPPORT_MESSAGES } from '@favo/shared'
import type { SupportTicket } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { ApiRequestError } from '@/lib/api'

interface ConversationProps<Ticket extends SupportTicket> {
  query: { data: Ticket | undefined; isPending: boolean; error: Error | null; refetch: () => unknown }
  listPath: string
  children: (ticket: Ticket) => ReactNode
}

/** The place of a ticket while it loads, fails or does not exist (SPEC-024, AC-27 and AC-30). */
export function Conversation<Ticket extends SupportTicket>({ query, listPath, children }: Readonly<ConversationProps<Ticket>>) {
  // On the phone it is the page, whose title is the subject once it is known
  const isPage = !useWideScreen()
  if (query.data) return children(query.data)
  return (
    <>
      {isPage && <h1 className="page-title sr-only">Chamado</h1>}
      <WithoutTicket query={query} listPath={listPath} />
    </>
  )
}

function WithoutTicket<Ticket extends SupportTicket>({ query, listPath }: Readonly<Omit<ConversationProps<Ticket>, 'children'>>) {
  if (query.isPending) return <p className="text-sm text-muted">Carregando...</p>
  if (!(query.error instanceof ApiRequestError && query.error.status === 404)) return <LoadFailure onRetry={() => void query.refetch()} />
  return (
    <div className="space-y-3">
      <FormAlert>{SUPPORT_MESSAGES.notFound}</FormAlert>
      <Link to={listPath} className="inline-block text-base font-semibold text-link hover:underline">
        Ver chamados
      </Link>
    </div>
  )
}
