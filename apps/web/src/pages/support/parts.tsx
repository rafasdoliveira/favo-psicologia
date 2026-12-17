import { useId } from 'react'
import { Link } from 'react-router-dom'
import { SUPPORT_MESSAGES, TICKET_STATUS_LABELS } from '@favo/shared'
import type { TicketStatus } from '@favo/shared'
import { buttonLink } from '@/components/auth/AuthLayout'
import { Textarea } from '@/components/ui/index'
import { cn } from '@/lib/utils'
import { ChoiceField } from '@/pages/schedule/form-parts'

export const LEAVE = { action: 'Sair sem enviar', description: SUPPORT_MESSAGES.leave, stay: 'Continuar escrevendo' }

export const openTicketLink = (
  <Link to="/support/new" className={cn(buttonLink, 'w-auto')}>
    Abrir chamado
  </Link>
)

export const backToTickets = (
  <Link to="/support" className="text-sm text-verde hover:underline">
    Voltar para os chamados
  </Link>
)

const STATUS_STYLES: Record<TicketStatus, string> = {
  open: 'bg-amber-50 text-amber-800',
  answered: 'bg-verde-claro text-verde-texto',
  closed: 'bg-slate-100 text-slate-600',
}

export function TicketStatusLabel({ status }: Readonly<{ status: TicketStatus }>) {
  return <span className={cn('rounded px-1.5 py-0.5 text-xs font-medium', STATUS_STYLES[status])}>{TICKET_STATUS_LABELS[status]}</span>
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
      <p id={warningId} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">{SUPPORT_MESSAGES.noPatientData}</p>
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
