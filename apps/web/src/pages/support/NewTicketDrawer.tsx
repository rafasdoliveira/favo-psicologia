import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatDateBr, saoPauloParts, SUPPORT_MESSAGES, supportTicketSchema, ticketCode, ticketNumberOf, validate } from '@favo/shared'
import type { SupportTicketSummary } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { Drawer } from '@/components/ui/drawer'
import { Button, Input } from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useOpenTicket } from '@/hooks/mutations/useSupportTicketMutations'
import { useClosedTicketQuery } from '@/hooks/queries/useSupportTickets'
import { useDebounced } from '@/hooks/useDebounced'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { LEAVE, MessageField } from './parts'

/** More than in a search: each digit typed is already a whole code, and maybe the one of another ticket. */
const CODE_DELAY_MS = 500

/** `/support/new`, over the page it was opened from (SPEC-013, SPEC-024, AC-17). */
export function NewTicketDrawer() {
  const { close, leaveTo } = useDrawerExit('/support')
  return (
    <Drawer title="Abrir chamado" onClose={close}>
      <NewTicket onSent={(id) => leaveTo(`/support/${id}`)} />
    </Drawer>
  )
}

function NewTicket({ onSent }: Readonly<{ onSent: (id: string) => void }>) {
  const [params] = useSearchParams()
  // The same in every try, so a ticket whose answer was lost is not stored twice (SPEC-013, AC-4)
  const [id] = useState<string>(() => crypto.randomUUID())
  const { form, change, fields, shell } = useSaveForm({
    initial: () => ({ id, subject: '', message: '', linkedCode: params.get('linked') ?? '' }),
    check: (typed) => validate(supportTicketSchema, typed),
    mutation: useOpenTicket(),
    onSaved: () => {
      notifySuccess(SUPPORT_MESSAGES.sent)
      onSent(id)
    },
    leave: LEAVE,
  })
  return (
    <FormShell submitLabel="Enviar chamado" pendingLabel="Enviando..." {...shell}>
      <TextField label="Assunto" value={form.subject} onChange={(event) => change({ subject: event.target.value })} error={fields.subject} autoComplete="off" />
      <MessageField label="Mensagem" hint={SUPPORT_MESSAGES.noPatientData} value={form.message} error={fields.message} onChange={(message) => change({ message })} />
      <LinkedTicketField code={form.linkedCode} error={fields.linkedCode} onChange={(linkedCode) => change({ linkedCode })} />
    </FormShell>
  )
}

interface LinkedTicketFieldProps {
  code: string
  error?: string
  onChange: (code: string) => void
}

/** The code of a closed ticket of hers, or the ticket once it is found (SPEC-024, AC-18 and AC-19). */
function LinkedTicketField({ code, error, onChange }: Readonly<LinkedTicketFieldProps>) {
  const settled = useDebounced(code, CODE_DELAY_MS)
  const number = ticketNumberOf(settled)
  const ticket = useClosedTicketQuery(number === null ? null : ticketCode(number))
  const field = useRef<HTMLInputElement>(null)
  const removeButton = useRef<HTMLButtonElement>(null)
  // Whoever had the focus gives place to the other
  const swapped = useRef(false)
  const found = settled === code ? ticket.data : undefined
  const hadFocus = useRef(false)
  useEffect(() => {
    // She may already be in another field when the ticket is found
    if (found && hadFocus.current) removeButton.current?.focus()
    if (!found && swapped.current) field.current?.focus()
    if (found) hadFocus.current = false
    swapped.current = false
  }, [found])

  const remove = () => {
    swapped.current = true
    onChange('')
  }
  const missing = settled === code && ticket.data === null ? SUPPORT_MESSAGES.linkedCode : undefined
  return (
    <div>
      {found ? (
        <LinkedTicket ticket={found} buttonRef={removeButton} onRemove={remove} />
      ) : (
        <ChoiceField label="Código de um chamado anterior" error={missing ?? error} hint={SUPPORT_MESSAGES.linkedCodeHint}>
          {(props) => (
            <Input
              {...props}
              ref={field}
              value={code}
              autoComplete="off"
              onFocus={() => (hadFocus.current = true)}
              onBlur={() => (hadFocus.current = false)}
              onChange={(event) => onChange(event.target.value)}
            />
          )}
        </ChoiceField>
      )}
      {/* The answer comes a while after she typed: always there, so a screen reader hears it */}
      <output className="sr-only">{found ? `Vinculado ao chamado ${found.code}: ${found.subject}` : missing}</output>
    </div>
  )
}

interface LinkedTicketProps {
  ticket: SupportTicketSummary
  buttonRef: React.RefObject<HTMLButtonElement>
  onRemove: () => void
}

function LinkedTicket({ ticket, buttonRef, onRemove }: Readonly<LinkedTicketProps>) {
  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend className="text-sm font-semibold text-ink">Código de um chamado anterior</legend>
      <div className="flex items-start justify-between gap-4 rounded-xl border border-line p-4">
        <div className="min-w-0 space-y-0.5 text-sm text-muted">
          <p>{ticket.code}</p>
          <p className="text-base font-bold text-ink [overflow-wrap:anywhere]">{ticket.subject}</p>
          <p>{ticket.closedAt ? `Fechado em ${formatDateBr(saoPauloParts(ticket.closedAt).date)}` : 'Fechado'}</p>
        </div>
        <Button ref={buttonRef} type="button" variant="ghost" size="sm" className="shrink-0 text-link" onClick={onRemove}>
          Remover
        </Button>
      </div>
    </fieldset>
  )
}
