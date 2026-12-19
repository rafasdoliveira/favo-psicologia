import { useRef, useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AUTH_MESSAGES, PLATFORM_TICKET_MESSAGES, SUPPORT_MESSAGES, supportReplySchema, validate } from '@favo/shared'
import type { PlatformTicket } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Textarea,
} from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useAnswerTicket, useCloseTicket } from '@/hooks/mutations/usePlatformTicketMutations'
import { usePlatformTicketQuery } from '@/hooks/queries/usePlatformTickets'
import { platformTicketKeys } from '@/hooks/queryKeys'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { ApiRequestError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { ChoiceField, readFailure } from '@/pages/schedule/form-parts'
import { LEAVE, MessageItem, TicketStatusLabel } from '@/pages/support/parts'
import { listPath } from './ticket-list-query'

/** `/admin/tickets/:id`: the messages of a ticket, its answer and its closing (SPEC-015). */
export function PlatformTicketPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const ticket = usePlatformTicketQuery(id)

  if (ticket.isPending) return <p className="text-sm text-muted">Carregando...</p>
  if (!ticket.data) {
    const notFound = ticket.error instanceof ApiRequestError && ticket.error.status === 404
    return (
      <div className="space-y-3">
        {notFound ? <FormAlert>{SUPPORT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void ticket.refetch()} />}
        <Link to={listPath(params)} className="text-sm text-primary hover:underline">
          Ver chamados
        </Link>
      </div>
    )
  }
  // What was typed and the messages belong to this ticket only
  return <TicketView key={id} ticket={ticket.data} />
}

function TicketView({ ticket }: Readonly<{ ticket: PlatformTicket }>) {
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const answer = useAnswerTicket(ticket.id)
  const close = useCloseTicket(ticket.id)
  const title = useRef<HTMLHeadingElement>(null)
  const [message, setMessage] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState('')
  const typed = message.trim() !== ''
  useUnsavedChanges(typed, LEAVE)

  const refuse = (error: string | undefined, text: string) => {
    setFieldError(error)
    setFormError(text)
  }

  const show = (changed: PlatformTicket, text: string) => {
    queryClient.setQueryData(platformTicketKeys.detail(changed.id), changed)
    setMessage('')
    refuse(undefined, '')
    notifySuccess(text)
    // The form, or the button, that had the focus is gone
    title.current?.focus()
  }

  const onFailure = (error: unknown) => {
    const failure = readFailure(error)
    if ('message' in failure) refuse(failure.fields.message, failure.message)
    // The button that had the focus was disabled while sending
    title.current?.focus()
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(supportReplySchema, { message })
    if (!result.success) return refuse(result.fields.message, AUTH_MESSAGES.invalidData)
    refuse(undefined, '')
    // These callbacks do not run once the page is closed: a late answer does not touch another ticket
    answer.mutate(result.data, { onSuccess: (changed) => show(changed, SUPPORT_MESSAGES.replied), onError: onFailure })
  }

  const confirmClose = () => {
    dismissNotices()
    refuse(undefined, '')
    const lastMessageId = ticket.messages[ticket.messages.length - 1]?.id ?? ''
    close.mutate({ lastMessageId }, { onSuccess: (changed) => show(changed, PLATFORM_TICKET_MESSAGES.closed), onError: onFailure })
  }

  const busy = answer.isPending || close.isPending
  const { subject, status, openedBy, messages } = ticket
  return (
    <div className="space-y-4">
      <Link to={listPath(params)} className="text-sm text-primary hover:underline">
        Voltar para os chamados
      </Link>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h1 ref={title} tabIndex={-1} className="min-w-0 break-words text-xl font-semibold text-ink focus:outline-none">
            {subject}
          </h1>
          <TicketStatusLabel status={status} />
        </div>
        <p className="break-words text-sm text-muted">
          Aberto por {openedBy.name} ({openedBy.email})
        </p>
      </div>
      <div className={cn('grid items-start gap-5', status === 'open' && 'lg:grid-cols-2')}>
        <ol className="space-y-3">
          {messages.map((item) => (
            <li key={item.id}>
              <MessageItem message={item} userName={openedBy.name} />
            </li>
          ))}
        </ol>
        {status !== 'closed' && (
          <div className="space-y-4">
            {status === 'open' && (
              <form id="answer" onSubmit={handleSubmit} noValidate>
                <fieldset disabled={busy} className="min-w-0">
                  <ChoiceField label="Resposta" error={fieldError}>
                    {(props) => <Textarea {...props} rows={6} value={message} onChange={(event) => setMessage(event.target.value)} />}
                  </ChoiceField>
                </fieldset>
              </form>
            )}
            {formError && <FormAlert>{formError}</FormAlert>}
            <div className="flex flex-wrap gap-2">
              {status === 'open' && (
                <Button type="submit" form="answer" disabled={busy}>
                  {answer.isPending ? 'Enviando...' : 'Enviar resposta'}
                </Button>
              )}
              <CloseTicket typed={typed} disabled={busy} closing={close.isPending} onConfirm={confirmClose} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

interface CloseTicketProps {
  typed: boolean
  disabled: boolean
  closing: boolean
  onConfirm: () => void
}

function CloseTicket({ typed, disabled, closing, onConfirm }: Readonly<CloseTicketProps>) {
  const confirmed = useRef(false)
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild onClick={() => (confirmed.current = false)}>
        <Button variant="outline" disabled={disabled}>
          {closing ? 'Fechando...' : 'Fechar chamado'}
        </Button>
      </AlertDialogTrigger>
      {/* After confirming, the page puts the focus on the title; the dialog would take it back to the button */}
      <AlertDialogContent onCloseAutoFocus={(event) => confirmed.current && event.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>{PLATFORM_TICKET_MESSAGES.confirmClose}</AlertDialogTitle>
          <AlertDialogDescription>
            {typed ? `${PLATFORM_TICKET_MESSAGES.closeEffect} ${SUPPORT_MESSAGES.leave}` : PLATFORM_TICKET_MESSAGES.closeEffect}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="outline">Cancelar</Button>
          </AlertDialogCancel>
          <AlertDialogAction asChild>
            <Button
              variant="destructive"
              onClick={() => {
                confirmed.current = true
                onConfirm()
              }}
            >
              Fechar chamado
            </Button>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
