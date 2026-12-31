import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'
import type { UseMutationResult } from '@tanstack/react-query'
import { AUTH_MESSAGES, PLATFORM_TICKET_MESSAGES, SUPPORT_MESSAGES, supportReplySchema, todayInSaoPaulo, validate } from '@favo/shared'
import type { SupportTicket, TicketCloseInput } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import type { TicketMessage } from '@/hooks/mutations/useSupportTicketMutations'
import { useLeave, useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { ApiRequestError } from '@/lib/api'
import { readFailure } from '@/pages/schedule/form-parts'
import { CloseTicket } from './CloseTicket'
import { historyOf } from './format'
import { LEAVE, MessageField, TicketStatusLabel } from './parts'
import { TicketHistory } from './TicketHistory'

interface Composer {
  label: string
  hint?: string
  submitLabel: string
  /** What it says once sent. */
  sent: string
  /** The button that brings the field, when it is not there from the start. */
  opensWith?: string
}

export interface TicketViewProps<Ticket extends SupportTicket> {
  ticket: Ticket
  /** Of the tickets of this side: `/support`. */
  path: string
  /** Who opened it, as the one reading calls them. */
  opener: string
  /** Under the subject and the code. */
  about: ReactNode
  waiting?: string
  /** Absent while the one reading cannot write. */
  composer?: Composer
  close: { label: string; effect: string; mutation: UseMutationResult<Ticket, Error, TicketCloseInput> }
  send: UseMutationResult<Ticket, Error, TicketMessage>
  /** What was sent is stored: the ticket as it is now. */
  onChanged: (ticket: Ticket) => void
  /** Read it again: a message arrived that is not on the screen. */
  onOutdated: () => void
  /** She chose this ticket, and did not find it open. */
  takesFocus: boolean
  /** She started to write in it. */
  onWriting: () => void
  /** After the history of a closed ticket. */
  children?: ReactNode
}

/** A ticket as a history, with what the one reading can do at its end (SPEC-024, AC-8 to AC-16 and AC-22 to AC-24). */
export function TicketView<Ticket extends SupportTicket>(props: Readonly<TicketViewProps<Ticket>>) {
  const { ticket, path, opener, about, waiting, composer, close, send, onChanged, onOutdated, takesFocus, onWriting, children } = props
  const { search } = useLocation()
  const wide = useWideScreen()
  const leave = useLeave()
  const title = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const formId = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const [messageId, setMessageId] = useState<string>(() => crypto.randomUUID())
  const [message, setMessage] = useState('')
  const [adding, setAdding] = useState(false)
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState('')
  const typed = message.trim() !== ''
  useUnsavedChanges(typed, LEAVE)

  useEffect(() => {
    if (takesFocus) title.current?.focus()
    // Only when it opens
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- later the focus is where she is
  }, [])

  const busy = send.isPending || close.mutation.isPending
  // What was refused is tried again from where it was tried; it is disabled until the answer comes
  const refused = useRef<RefObject<HTMLElement> | null>(null)
  const [refusals, setRefusals] = useState(0)
  useEffect(() => {
    if (busy || !refused.current) return
    const place = refused.current.current ?? title.current
    refused.current = null
    place?.focus()
  }, [busy, refusals])

  const refuse = (error: string | undefined, text: string) => {
    setFieldError(error)
    setFormError(text)
  }
  const forget = () => {
    setMessage('')
    setAdding(false)
    refuse(undefined, '')
  }
  // The form, or the button, that had the focus is gone or was disabled while sending. The page stays where she was reading
  const focusTitle = () => title.current?.focus({ preventScroll: true })
  const show = (changed: Ticket, text: string) => {
    onChanged(changed)
    forget()
    setMessageId(crypto.randomUUID())
    notifySuccess(text)
    focusTitle()
  }
  const failedFrom = (from: RefObject<HTMLElement>) => (error: unknown) => {
    const failure = readFailure(error)
    if ('message' in failure) refuse(failure.fields.message, failure.message)
    if (error instanceof ApiRequestError && isNewMessage(error.message)) onOutdated()
    refused.current = from
    setRefusals((count) => count + 1)
  }
  const lastMessageId = ticket.messages[ticket.messages.length - 1]?.id ?? ''

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!composer) return
    dismissNotices()
    const result = validate(supportReplySchema, { id: messageId, message })
    if (!result.success) {
      field.current?.focus()
      return refuse(result.fields.message, AUTH_MESSAGES.invalidData)
    }
    refuse(undefined, '')
    // These callbacks do not run once the page is closed: a late answer does not touch another ticket
    send.mutate({ ...result.data, lastMessageId }, { onSuccess: (changed) => show(changed, composer.sent), onError: failedFrom(field) })
  }
  const confirmClose = () => {
    dismissNotices()
    refuse(undefined, '')
    close.mutation.mutate({ lastMessageId }, { onSuccess: (changed) => show(changed, SUPPORT_MESSAGES.closed), onError: failedFrom(closeButton) })
  }
  const write = (text: string) => {
    setMessage(text)
    // An answer that is no longer waited for would take the field away with the text
    setAdding(true)
    onWriting()
  }

  const collapsed = composer?.opensWith !== undefined && !adding
  // On the phone it is the page
  const Title = wide ? 'h2' : 'h1'
  return (
    <section aria-labelledby={titleId} className="min-w-0 space-y-5">
      <div className="grid gap-x-6 gap-y-3 border-b border-line pb-5 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0 space-y-1.5">
          <Title id={titleId} ref={title} tabIndex={-1} className="text-2xl font-bold tracking-[-0.02em] text-ink [overflow-wrap:anywhere] focus:outline-none">
            {ticket.subject}
          </Title>
          <TicketCode code={ticket.code} />
          {about}
        </div>
        <div>
          <TicketStatusLabel status={ticket.status} />
        </div>
      </div>
      <TicketHistory items={historyOf(ticket, opener, todayInSaoPaulo())} waiting={waiting} pathOf={(id) => `${path}/${id}${search}`} />
      {ticket.status === 'closed' ? (
        children
      ) : (
        <div className="space-y-4 border-t border-line pt-5">
          {composer && !collapsed && (
            <form id={formId} onSubmit={handleSubmit} noValidate>
              <fieldset disabled={busy} className="min-w-0">
                <MessageField label={composer.label} hint={composer.hint} value={message} error={fieldError} fieldRef={field} takesFocus={adding} onChange={write} />
              </fieldset>
            </form>
          )}
          {formError && <FormAlert form={formId}>{formError}</FormAlert>}
          <div className="flex flex-wrap gap-3">
            {composer && collapsed && (
              <Button variant="soft" disabled={busy} onClick={() => setAdding(true)}>
                {composer.opensWith}
              </Button>
            )}
            {composer && !collapsed && (
              <Button type="submit" form={formId} disabled={busy}>
                {send.isPending ? 'Enviando...' : composer.submitLabel}
              </Button>
            )}
            {adding && composer?.opensWith ? (
              <Button variant="outline" disabled={busy} onClick={() => leave(forget, focusTitle)}>
                Cancelar
              </Button>
            ) : (
              <CloseTicket label={close.label} effect={close.effect} typed={typed} disabled={busy} closing={close.mutation.isPending} buttonRef={closeButton} onConfirm={confirmClose} />
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function isNewMessage(message: string) {
  return message === SUPPORT_MESSAGES.newMessage || message === PLATFORM_TICKET_MESSAGES.newMessage
}

/** The code, to say to the other side or to link a new ticket to this one (AC-10). */
function TicketCode({ code }: Readonly<{ code: string }>) {
  const [refused, setRefused] = useState(false)
  const copy = async () => {
    dismissNotices()
    setRefused(false)
    try {
      await navigator.clipboard.writeText(code)
      notifySuccess(SUPPORT_MESSAGES.copied)
    } catch {
      setRefused(true)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 text-base">
      <span className="font-semibold text-ink">{code}</span>
      <button
        type="button"
        onClick={() => void copy()}
        className="min-h-6 rounded-sm font-semibold text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        Copiar código
      </button>
      {refused && (
        <span role="alert" className="text-sm text-danger">
          {SUPPORT_MESSAGES.notCopied}
        </span>
      )}
    </div>
  )
}
