import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { CalendarDays } from 'lucide-react'
import { formatDateBr, formatPeriod, isRealDate } from '@favo/shared'
import { completeTyped, fromTyped, toTyped } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { Calendar } from './calendar'
import { Label } from './index'
import { MaskedInput } from './masked-input'
import { choiceListStyles } from './select'

const boxStyles =
  'flex h-[2.875rem] w-full items-center rounded-lg border border-field bg-surface transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary has-[input:disabled]:opacity-50'

type FieldAttributes = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>

interface DateInputProps extends FieldAttributes {
  value: string
  onChange: (value: string) => void
}

/** Where a date is typed as `dd/mm/aaaa`; `onLeave` receives it completed. */
function DateInput({ value, onChange, onLeave, className, ...props }: Readonly<DateInputProps & { onLeave?: (value: string) => void }>) {
  const complete = () => {
    const whole = fromTyped(completeTyped(value))
    if (whole !== value) onChange(whole)
    return whole
  }
  return (
    <MaskedInput
      autoComplete="off"
      {...props}
      mask="date"
      inputMode="numeric"
      placeholder="dd/mm/aaaa"
      value={toTyped(value)}
      onChange={(event) => onChange(fromTyped(event.target.value))}
      onBlur={() => onLeave?.(complete())}
      // Enter sends the form without leaving the field
      onKeyDown={(event) => {
        if (event.key === 'Enter') complete()
      }}
      // The box around it has the border and the ring
      className={cn('h-full min-w-0 flex-1 border-0 bg-transparent focus:ring-0', className)}
    />
  )
}

interface CalendarButtonProps {
  /** The field, for who does not see it beside the button. */
  label: string
  /** The date or the period chosen, as it is read. */
  chosen?: string
  hint?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  disabled?: boolean
  children: ReactNode
}

function CalendarButton({ label, chosen, hint, open, onOpenChange, disabled, children }: Readonly<CalendarButtonProps>) {
  const hintId = useId()
  return (
    <PopoverPrimitive.Root modal open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger
        type="button"
        aria-label={`Abrir calendário: ${label}${chosen ? `, ${chosen}` : ''}`}
        disabled={disabled}
        className="flex h-full w-10 shrink-0 items-center justify-center rounded-r-lg text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
      >
        <CalendarDays className="h-4 w-4" aria-hidden="true" />
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="end"
          sideOffset={4}
          collisionPadding={8}
          aria-label={`Calendário: ${label}`}
          aria-describedby={hint ? hintId : undefined}
          // The calendar puts the focus on the day by itself
          onOpenAutoFocus={(event) => event.preventDefault()}
          className={cn(choiceListStyles, 'max-h-[var(--radix-popover-content-available-height)] overflow-y-auto')}
        >
          {hint && (
            <p id={hintId} aria-live="polite" className="px-4 pt-3 text-sm text-muted">
              {hint}
            </p>
          )}
          {children}
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}

interface DatePickerProps extends DateInputProps {
  /** The label of the field, which the calendar is announced with. */
  label: string
  /** The last day the calendar offers, such as today for a date of birth; the validation is still the schema's. */
  max?: string
  /** The first year the calendar offers, for dates far in the past. */
  firstYear?: number
}

/** A date, typed or chosen in the calendar (shadcn/ui Date Picker). The value is `YYYY-MM-DD`, or what is typed until it is whole. */
export function DatePicker({ label, value, onChange, max, firstYear, className, ...props }: Readonly<DatePickerProps>) {
  const [open, setOpen] = useState(false)
  return (
    <div className={cn(boxStyles, props['aria-invalid'] && 'border-danger', className)}>
      <DateInput {...props} value={value} onChange={onChange} />
      <CalendarButton label={label} chosen={isRealDate(value) ? formatDateBr(value) : undefined} open={open} onOpenChange={setOpen} disabled={props.disabled}>
        <Calendar
          chosen={{ from: isRealDate(value) ? value : undefined }}
          max={max}
          firstYear={firstYear}
          onChoose={(date) => {
            onChange(date)
            setOpen(false)
          }}
        />
      </CalendarButton>
    </div>
  )
}

export interface DateRange {
  from: string
  to: string
}

interface DateRangePickerProps {
  /** The name of the period, for who does not see the two dates together. */
  name: string
  /** What is typed on each side: "Criada de" and "até". */
  labels: DateRange
  value: DateRange
  onChange: (range: DateRange) => void
  /** Leaving one of the dates, with the period as it stays. */
  onLeave?: (range: DateRange) => void
  /** The id of the message of the error, when there is one. */
  errorId?: string
}

/** A period in one field: the two dates, typed or chosen in the same calendar. */
export function DateRangePicker({ name, labels, value, onChange, onLeave, errorId }: Readonly<DateRangePickerProps>) {
  const id = useId()
  const [open, setOpen] = useState(false)
  // The first day clicked; the period only changes with the second
  const [start, setStart] = useState<string>()
  const show = (next: boolean) => {
    setStart(undefined)
    setOpen(next)
  }

  const choose = (date: string) => {
    if (!start) return setStart(date)
    onChange(date < start ? { from: date, to: start } : { from: start, to: date })
    show(false)
  }

  const input = (side: keyof DateRange) => (
    <DateInput
      id={`${id}-${side}`}
      value={value[side]}
      onChange={(date) => onChange({ ...value, [side]: date })}
      onLeave={(date) => onLeave?.({ ...value, [side]: date })}
      aria-invalid={errorId ? true : undefined}
      aria-describedby={errorId}
      className={side === 'to' ? 'px-2' : 'pr-1'}
    />
  )
  const real = (date: string) => (isRealDate(date) ? date : undefined)
  return (
    <fieldset aria-label={name} className="min-w-0 space-y-1.5">
      <Label htmlFor={`${id}-from`}>{labels.from}</Label>
      <div className={cn(boxStyles, errorId && 'border-danger')}>
        {input('from')}
        <label htmlFor={`${id}-to`} className="shrink-0 text-sm text-muted">
          {labels.to}
        </label>
        {input('to')}
        <CalendarButton
          label={name}
          chosen={isRealDate(value.from) && isRealDate(value.to) ? formatPeriod(value) : undefined}
          hint={start ? 'Escolha o último dia.' : 'Escolha o primeiro dia.'}
          open={open}
          onOpenChange={show}
        >
          <Calendar chosen={start ? { from: start } : { from: real(value.from), to: real(value.to) }} onChoose={choose} />
        </CalendarButton>
      </div>
    </fieldset>
  )
}
