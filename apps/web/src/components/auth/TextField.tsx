import { useId, type InputHTMLAttributes } from 'react'
import { Input, Label } from '@/components/ui/index'
import { MaskedInput } from '@/components/ui/masked-input'
import type { Mask } from '@/lib/masks'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
  value: string
  /** Puts the symbols of a phone or CPF in while the person types. */
  mask?: Mask
}

/** A labeled input whose error is announced as its description. */
export function TextField({ label, error, hint, mask, ...props }: Readonly<TextFieldProps>) {
  const id = useId()
  const descriptionId = `${id}-description`
  const description = error ?? hint
  const field = {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': description ? descriptionId : undefined,
    className: error ? 'border-danger focus:ring-danger' : undefined,
    ...props,
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {mask ? <MaskedInput {...field} mask={mask} /> : <Input {...field} />}
      {description && (
        <p id={descriptionId} className={error ? 'text-xs text-danger' : 'text-xs text-muted'}>
          {description}
        </p>
      )}
    </div>
  )
}
