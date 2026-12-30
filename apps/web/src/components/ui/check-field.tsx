import { useId, type ReactNode } from 'react'
import { Checkbox } from './index'

interface CheckFieldProps {
  label: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
}

/** A checkbox with its text, which also marks it. */
export function CheckField({ label, checked, onChange }: Readonly<CheckFieldProps>) {
  const id = useId()
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} className="mt-0.5" />
      <label htmlFor={id} className="text-sm text-body">
        {label}
      </label>
    </div>
  )
}
