import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Checkbox } from './index'

interface CheckFieldProps {
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  error?: string
  /** The id of the message, when it is about more than this checkbox: under the group, and not here. */
  refusedBy?: string
}

/** A checkbox with its text, which also marks it. */
export function CheckField({ label, checked, onChange, error, refusedBy }: Readonly<CheckFieldProps>) {
  const id = useId()
  return (
    <div className="space-y-1.5">
      <div className="flex items-start gap-2">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
          aria-invalid={error || refusedBy ? true : undefined}
          aria-describedby={error ? `${id}-error` : refusedBy}
          className={cn('mt-0.5', (error || refusedBy) && 'border-danger')}
        />
        <label htmlFor={id} className="text-sm text-body">
          {label}
        </label>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
