import { useId } from 'react'
import { Checkbox, Label } from '@/components/ui/index'

interface CheckFieldProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/** A checkbox with its label beside it. */
export function CheckField({ label, checked, onChange }: Readonly<CheckFieldProps>) {
  const id = useId()
  return (
    <div className="flex items-center gap-2 py-1">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <Label htmlFor={id} className="font-normal text-body">
        {label}
      </Label>
    </div>
  )
}
