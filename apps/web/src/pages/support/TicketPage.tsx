import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AUTH_MESSAGES, SUPPORT_MESSAGES, supportReplySchema, validate } from '@favo/shared'
import type { SupportMessage, SupportTicket } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { Button } from '@/components/ui/index'
import { useReplyToTicket } from '@/hooks/mutations/useSupportTicketMutations'
import { useSupportTicketQuery } from '@/hooks/queries/useSupportTickets'
import { supportKeys } from '@/hooks/queryKeys'
import { useNotice } from '@/hooks/useNotice'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ApiRequestError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { readFailure } from '@/pages/schedule/form-parts'
import { dateAtTime } from '@/pages/schedule/format'
import { backToTickets, LEAVE, MessageField, openTicketLink, TicketStatusLabel } from './parts'

/** `/support/:id`: the messages of a ticket, and the reply to an answered one (SPEC-013). */
export function TicketPage() {
  const { id = '' } = useParams()
  const queryClient = useQueryClient()
  const ticket = useSupportTicketQuery(id)
  const [notice, setNotice] = useNotice()

  const showReplied = (replied: SupportTicket) => {
    queryClient.setQueryData(supportKeys.detail(id), replied)
    setNotice(SUPPORT_MESSAGES.replied)
  }

  if (ticket.isPending) return <p className="text-sm text-slate-500">Carregando...</p>
  if (!ticket.data) {
    const notFound = ticket.error instanceof ApiRequestError && ticket.error.status === 404
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        {/* "Chamado enviado.": it was, even if it could not be read again */}
        {notice && <Notice>{notice}</Notice>}
        {notFound ? <FormAlert>{SUPPORT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void ticket.refetch()} />}
        <Link to="/support" className="text-sm text-verde hover:underline">
          Ver chamados
        </Link>
      </div>
    )
  }

  const { subject, status, messages } = ticket.data
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {backToTickets}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 break-words text-lg font-semibold text-slate-900">{subject}</h1>
        <TicketStatusLabel status={status} />
      </div>
      {notice && <Notice>{notice}</Notice>}
      <ol className="space-y-3">
        {messages.map((message) => (
          <li key={message.id}>
            <MessageItem message={message} />
          </li>
        ))}
      </ol>
      <NextStep key={id} ticket={ticket.data} onReplied={showReplied} />
    </div>
  )
}

function MessageItem({ message }: Readonly<{ message: SupportMessage }>) {
  const fromPlatform = message.author === 'platform'
  return (
    <article className={cn('space-y-1 rounded-lg border p-4 text-sm', fromPlatform ? 'border-verde-claro bg-verde-claro/40' : 'border-slate-200 bg-white')}>
      <p className="flex flex-wrap gap-x-2 text-xs text-slate-500">
        <span className="font-medium text-slate-700">{fromPlatform ? 'Equipe da plataforma' : 'Você'}</span>
        <span>{dateAtTime(message.sentAt)}</span>
      </p>
      <p className="whitespace-pre-wrap break-words text-slate-700">{message.text}</p>
    </article>
  )
}

interface NextStepProps {
  ticket: SupportTicket
  onReplied: (ticket: SupportTicket) => void
}

function NextStep({ ticket, onReplied }: Readonly<NextStepProps>) {
  if (ticket.status === 'open') return <p className="text-sm text-slate-600">{SUPPORT_MESSAGES.waiting}</p>
  if (ticket.status === 'closed') {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600">{SUPPORT_MESSAGES.closed}</p>
        {openTicketLink}
      </div>
    )
  }
  return <ReplyForm id={ticket.id} onReplied={onReplied} />
}

function ReplyForm({ id, onReplied }: Readonly<{ id: string; onReplied: NextStepProps['onReplied'] }>) {
  const reply = useReplyToTicket(id)
  const [message, setMessage] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState('')
  useUnsavedChanges(message.trim() !== '', LEAVE)

  const refuse = (error: string | undefined, text: string) => {
    setFieldError(error)
    setFormError(text)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const result = validate(supportReplySchema, { message })
    if (!result.success) return refuse(result.fields.message, AUTH_MESSAGES.invalidData)
    refuse(undefined, '')
    // These callbacks do not run once the page is closed: a late answer does not close the form over another reply
    reply.mutate(result.data, {
      onSuccess: onReplied,
      onError: (error) => {
        const failure = readFailure(error)
        if ('message' in failure) refuse(failure.fields.message, failure.message)
      },
    })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <fieldset disabled={reply.isPending} className="min-w-0">
        <MessageField label="Sua resposta" value={message} error={fieldError} onChange={setMessage} />
      </fieldset>
      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" disabled={reply.isPending}>
        {reply.isPending ? 'Enviando...' : 'Enviar resposta'}
      </Button>
    </form>
  )
}
