import { useId } from 'react'
import { Checkbox, Label } from '@/components/ui/index'

interface CheckFieldProps {
  label: string
  checked: boolean
  error?: string
  onChange: (checked: boolean) => void
}

/** A checkbox with its label beside it. */
export function CheckField({ label, checked, error, onChange }: Readonly<CheckFieldProps>) {
  const id = useId()
  return (
    <div className="space-y-1.5 py-1">
      <div className="flex items-center gap-2">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(value) => onChange(value === true)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <Label htmlFor={id} className="font-normal text-body">
          {label}
        </Label>
      </div>
      {error && (
        <p id={`${id}-error`} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
