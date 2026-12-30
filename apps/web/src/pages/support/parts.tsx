import { useId } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PLATFORM_TICKET_MESSAGES, SUPPORT_MESSAGES, TICKET_STATUS_LABELS } from '@favo/shared'
import type { SupportMessage, SupportTicketSummary, TicketStatus } from '@favo/shared'
import { buttonLink } from '@/components/auth/AuthLayout'
import { Textarea } from '@/components/ui/index'
import { positionQuery, readPosition } from '@/lib/page-param'
import { cn } from '@/lib/utils'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { dateAtTime } from '@/pages/schedule/format'

export const LEAVE = { action: 'Sair sem enviar', description: SUPPORT_MESSAGES.leave, stay: 'Continuar escrevendo' }

/** The page and the size of the list, which the pages of a ticket carry to go back to it. */
function useListQuery() {
  const [params] = useSearchParams()
  return positionQuery(readPosition(params))
}

export function OpenTicketLink() {
  return (
    <Link to={`/support/new${useListQuery()}`} className={cn(buttonLink, 'w-auto')}>
      Abrir chamado
    </Link>
  )
}

export function BackToTickets({ children = 'Voltar para os chamados' }: Readonly<{ children?: string }>) {
  return (
    <Link to={`/support${useListQuery()}`} className="text-sm text-link hover:underline">
      {children}
    </Link>
  )
}

const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'bg-warning-soft text-warning',
  answered: 'bg-primary-soft text-primary-strong',
  closed: 'bg-subtle text-muted',
}

export function TicketStatusLabel({ status }: Readonly<{ status: TicketStatus }>) {
  return <span className={cn('rounded px-1.5 py-0.5 text-xs font-medium', STATUS_STYLES[status])}>{TICKET_STATUS_LABELS[status]}</span>
}

export function lastMessage(ticket: SupportTicketSummary) {
  return `Última mensagem em ${dateAtTime(ticket.lastMessageAt)}`
}

interface MessageItemProps {
  message: SupportMessage
  /** Who opened the ticket, as the one reading calls them. */
  userName: string
}

/** A message of a ticket, the same for who opened it and for the platform admin. */
export function MessageItem({ message, userName }: Readonly<MessageItemProps>) {
  const fromPlatform = message.author === 'platform'
  return (
    <article className={cn('space-y-1 rounded-lg border p-4 text-sm', fromPlatform ? 'border-primary/30 bg-primary-soft/60' : 'border-line bg-surface')}>
      <p className="flex flex-wrap gap-x-2 text-xs text-muted">
        <span className="font-medium text-body">{fromPlatform ? PLATFORM_TICKET_MESSAGES.team : userName}</span>
        <span>{dateAtTime(message.sentAt)}</span>
      </p>
      <p className="max-w-[75ch] whitespace-pre-wrap break-words text-base text-body">{message.text}</p>
    </article>
  )
}

interface MessageFieldProps {
  label: string
  value: string
  error?: string
  onChange: (value: string) => void
}

/** What she writes to the platform, under the warning against data of patients (AC-2, ADR-023). */
export function MessageField({ label, value, error, onChange }: Readonly<MessageFieldProps>) {
  const warningId = useId()
  return (
    <div className="space-y-3">
      <p id={warningId} className="rounded-lg border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-warning">{SUPPORT_MESSAGES.noPatientData}</p>
      <ChoiceField label={label} error={error}>
        {(props) => (
          <Textarea
            {...props}
            // The warning is read with the field too
            aria-describedby={[warningId, props['aria-describedby']].filter(Boolean).join(' ')}
            rows={6}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        )}
      </ChoiceField>
    </div>
  )
}
