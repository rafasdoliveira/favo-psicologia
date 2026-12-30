import { useEffect, useRef, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { SUPPORT_MESSAGES, TICKET_STATUS_LABELS } from '@favo/shared'
import type { TicketStatus } from '@favo/shared'
import { buttonStyles, Textarea } from '@/components/ui/index'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { cn } from '@/lib/utils'
import { ChoiceField } from '@/pages/schedule/form-parts'

export const LEAVE = { action: 'Sair sem enviar', description: SUPPORT_MESSAGES.leave, stay: 'Continuar escrevendo' }

export function OpenTicketLink() {
  return (
    <Link {...useDrawerLink('/support/new')} className={cn(buttonStyles(), 'shrink-0')}>
      Abrir chamado
    </Link>
  )
}

const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'border-transparent bg-warning-soft text-warning',
  answered: 'border-transparent bg-primary-soft text-primary-strong',
  closed: 'border-line bg-surface text-muted',
}

export function TicketStatusLabel({ status }: Readonly<{ status: TicketStatus }>) {
  return <span className={cn('shrink-0 rounded-md border px-2 py-0.5 text-sm font-medium', STATUS_STYLES[status])}>{TICKET_STATUS_LABELS[status]}</span>
}

interface MessageFieldProps {
  label: string
  value: string
  error?: string
  hint?: string
  /** It came with a button, which gave place to it. */
  takesFocus?: boolean
  fieldRef?: RefObject<HTMLTextAreaElement>
  onChange: (value: string) => void
}

export function MessageField({ label, value, error, hint, takesFocus = false, fieldRef, onChange }: Readonly<MessageFieldProps>) {
  const own = useRef<HTMLTextAreaElement>(null)
  const field = fieldRef ?? own
  useEffect(() => {
    if (takesFocus) field.current?.focus()
  }, [takesFocus, field])
  return (
    <ChoiceField label={label} error={error} hint={hint}>
      {(props) => <Textarea {...props} ref={field} rows={5} value={value} onChange={(event) => onChange(event.target.value)} />}
    </ChoiceField>
  )
}
