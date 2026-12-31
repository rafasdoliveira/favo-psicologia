import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input, Label } from '@/components/ui/index'
import { MaskedInput } from '@/components/ui/masked-input'
import type { Mask } from '@/lib/masks'
import { cn } from '@/lib/utils'

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  hint?: string
  value: string
  /** Puts the symbols of a phone, a CPF or a CEP in while the person types. */
  mask?: Mask
}

/** A labeled input whose error is announced as its description; a password one can be shown. */
export function TextField({ label, error, hint, mask, className, ...props }: Readonly<TextFieldProps>) {
  const id = useId()
  const descriptionId = `${id}-description`
  const description = error ?? hint
  const isPassword = props.type === 'password'
  const field = {
    id,
    'aria-invalid': error ? true : undefined,
    ...props,
    'aria-describedby': description ? descriptionId : props['aria-describedby'],
    className: cn(error && 'border-danger focus:ring-danger', isPassword && 'pr-11', className),
  }
  return (
    <div className="space-y-1.5">
      <Label id={`${id}-label`} htmlFor={id}>
        {label}
      </Label>
      {isPassword ? <PasswordInput {...field} labelId={`${id}-label`} /> : mask ? <MaskedInput {...field} mask={mask} /> : <Input {...field} />}
      {description && (
        <p id={descriptionId} className={error ? 'text-xs text-danger' : 'text-xs text-muted'}>
          {description}
        </p>
      )}
    </div>
  )
}

/** A password input with the button that shows what was typed; sending the form hides it again. */
function PasswordInput({ labelId, className, ...props }: Readonly<InputHTMLAttributes<HTMLInputElement> & { labelId: string }>) {
  const [visible, setVisible] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const form = input.current?.form
    if (!form) return
    const hide = () => setVisible(false)
    form.addEventListener('submit', hide)
    return () => form.removeEventListener('submit', hide)
  }, [])
  const Icon = visible ? EyeOff : Eye
  return (
    <div className="relative">
      {/* Edge draws an eye of its own in a password field, which would sit under this one */}
      <Input
        ref={input}
        {...props}
        type={visible ? 'text' : 'password'}
        className={cn(className, '[&::-ms-clear]:hidden [&::-ms-reveal]:hidden')}
      />
      <button
        type="button"
        aria-label="Mostrar senha"
        aria-pressed={visible}
        aria-describedby={labelId}
        disabled={props.disabled}
        onClick={() => setVisible((shown) => !shown)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
