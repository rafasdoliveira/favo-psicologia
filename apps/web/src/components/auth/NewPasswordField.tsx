import { useId, type ChangeEventHandler } from 'react'
import { Check, Circle } from 'lucide-react'
import { PASSWORD_RULES } from '@favo/shared'
import { useDebounced } from '@/hooks/useDebounced'
import { cn } from '@/lib/utils'
import { TextField } from './TextField'

const ANNOUNCE_DELAY_MS = 1000

interface NewPasswordFieldProps {
  label: string
  value: string
  error?: string
  onChange: ChangeEventHandler<HTMLInputElement>
}

/** Where a password is created, with what it needs marked as met while she types. */
export function NewPasswordField({ label, value, error, onChange }: Readonly<NewPasswordFieldProps>) {
  const listId = useId()
  const missing = PASSWORD_RULES.filter((rule) => !rule.isMet(value)).map((rule) => rule.label.toLowerCase())
  const progress = missing.length > 0 ? `Falta: ${missing.join(', ')}.` : 'A senha atende a todos os requisitos.'
  // Once she stops typing, not to talk over the keys
  const announced = useDebounced(value && progress, ANNOUNCE_DELAY_MS)
  return (
    <div className="space-y-2">
      <TextField
        label={label}
        type="password"
        value={value}
        onChange={onChange}
        // The error is about the password sent: over one that meets every rule, it would deny the list below
        error={missing.length > 0 ? error : undefined}
        autoComplete="new-password"
        aria-describedby={listId}
      />
      <ul id={listId} aria-label="Requisitos da senha" className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        {PASSWORD_RULES.map((rule) => {
          const isMet = rule.isMet(value)
          const Icon = isMet ? Check : Circle
          return (
            <li key={rule.label} className={cn('flex items-center gap-1.5', isMet ? 'font-medium text-primary-strong' : 'text-muted')}>
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {rule.label}
                <span className="sr-only">{isMet ? ': atendido. ' : ': falta. '}</span>
              </span>
            </li>
          )
        })}
      </ul>
      <output className="sr-only">{announced}</output>
    </div>
  )
}
