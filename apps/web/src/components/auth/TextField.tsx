import { useId, type InputHTMLAttributes } from 'react'
import { Input, Label } from '@/components/ui/index'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
}

/** A labeled input whose error is announced as its description. */
export function TextField({ label, error, hint, ...props }: Readonly<TextFieldProps>) {
  const id = useId()
  const descriptionId = `${id}-description`
  const description = error ?? hint
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={description ? descriptionId : undefined}
        className={error ? 'border-red-400 focus:ring-red-400' : undefined}
        {...props}
      />
      {description && (
        <p id={descriptionId} className={error ? 'text-xs text-red-600' : 'text-xs text-slate-500'}>
          {description}
        </p>
      )}
    </div>
  )
}
