import type { PointerEvent, Ref } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

/** The look of the closed field, shared with `Combobox`. */
export const choiceFieldStyles =
  'flex h-[2.875rem] w-full max-w-full items-center justify-between gap-2 rounded-lg border border-field bg-surface px-3 text-left text-base text-ink focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary disabled:cursor-not-allowed disabled:opacity-50'

/** What was chosen, cut with an ellipsis; without a width of its own, a long name does not widen the page on the phone. */
export const choiceTextStyles = 'w-0 grow truncate'

/** The surface that opens with the options, shared with `Combobox`. */
export const choiceListStyles =
  'z-50 overflow-hidden rounded-lg border border-line bg-surface shadow-xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0'

/** The option the arrows are on has the ring of the focus: the background alone can hardly be seen. */
export const choiceItemStyles = 'relative flex min-h-10 cursor-pointer select-none items-center rounded-md py-2 pl-3 pr-9 text-base text-ink outline-none'

export interface ChoiceOption<Value extends string = string> {
  value: Value
  label: string
}

/** What a field of choice has in common: the id and the `aria-*` come from `ChoiceField` in a form. */
export interface ChoiceFieldProps<Value extends string> {
  id: string
  /** One that is not among the options shows the placeholder. */
  value: string
  options: readonly ChoiceOption<Value>[]
  onChange: (value: Value) => void
  placeholder?: string
  /** For a field without a visible label. */
  'aria-label'?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
  className?: string
}

interface SelectProps<Value extends string> extends ChoiceFieldProps<Value> {
  triggerRef?: Ref<HTMLButtonElement>
  disabled?: boolean
}

// Radix keeps the empty text for "nothing chosen", but here it is a choice too, such as "Todas"
const toItem = (value: string) => `option:${value}`

/** A choice among a few fixed options (shadcn/ui Select); a long list, which needs a search, uses `Combobox`. */
export function Select<Value extends string>(props: Readonly<SelectProps<Value>>) {
  const { value, options, onChange, placeholder = 'Escolha', className, triggerRef, ...field } = props
  const chosen = options.some((option) => option.value === value)

  const choose = (item: string) => {
    // Inside a form, Radix may also report the empty text of its hidden native field, which nobody chose
    const option = options.find((candidate) => toItem(candidate.value) === item)
    if (option) onChange(option.value)
  }

  // Radix opens on this event, which a button disabled by its fieldset still gets
  const stayClosedIfDisabled = (event: PointerEvent) => {
    if (event.currentTarget.matches(':disabled')) event.preventDefault()
  }

  return (
    <SelectPrimitive.Root value={chosen ? toItem(value) : ''} onValueChange={choose}>
      <SelectPrimitive.Trigger
        ref={triggerRef}
        onPointerDown={stayClosedIfDisabled}
        className={cn(choiceFieldStyles, 'data-[placeholder]:text-muted aria-[invalid=true]:border-danger', className)}
        {...field}
      >
        <span className={choiceTextStyles}>
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          collisionPadding={16}
          className={cn(
            choiceListStyles,
            'max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]',
          )}
        >
          <SelectPrimitive.ScrollUpButton className="flex h-6 items-center justify-center text-muted">
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </SelectPrimitive.ScrollUpButton>
          <SelectPrimitive.Viewport className="p-1">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={toItem(option.value)}
                className={cn(choiceItemStyles, 'data-[highlighted]:bg-subtle data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-primary')}
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-3">
                  <Check className="h-4 w-4 text-primary" aria-hidden="true" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="flex h-6 items-center justify-center text-muted">
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  )
}
