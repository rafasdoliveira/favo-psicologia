import { useId, useRef, useState, type KeyboardEvent } from 'react'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { Command } from 'cmdk'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './index'
import { choiceFieldStyles, choiceItemStyles, choiceListStyles, choiceTextStyles, type ChoiceFieldProps, type ChoiceOption } from './select'

export interface ComboboxOption<Value extends string = string> extends ChoiceOption<Value> {
  /** Another name the search finds it by, which is not shown. */
  otherName?: string
}

interface ComboboxProps<Value extends string> extends Omit<ChoiceFieldProps<Value>, 'options'> {
  options: readonly ComboboxOption<Value>[]
  /** The name of the field where the search is typed, such as "Buscar paciente". */
  searchLabel: string
  /** The name of the list, such as "Pacientes". */
  listLabel: string
  /** What shows when no option has what was typed. */
  empty: string
  /** Why the options are not all there, such as while they load. */
  status?: string
  /** What only a screen reader is told, such as how many were found. */
  announcement?: string
  /** Tries again what the status says that failed. */
  onRetry?: () => void
  /** What was chosen, for when it is not among the options shown. */
  chosenLabel?: string
  /** What is typed in the search, and the empty text when the list closes. */
  onSearch?: (search: string) => void
  /** The options are already what the search found, so they are not filtered here. */
  searched?: boolean
}

// The longest search the API takes
const MAX_SEARCH = 200

/** Without accents or capitals: "jose" finds "José". */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Every word typed is in the label, in any order, or every one in the other name. */
export function matches({ label, otherName }: ComboboxOption, search: string) {
  const words = plain(search).split(/\s+/)
  return [label, otherName].some((name) => name !== undefined && words.every((word) => plain(name).includes(word)))
}

// cmdk takes the text of an item with an empty value, but here the empty text is a choice too, such as "Todos os pacientes"
const toItem = (value: string) => `option:${value}`

/** A choice in a long list, with a search by part of the name (shadcn/ui Combobox); a few fixed options use `Select`. */
export function Combobox<Value extends string>(props: Readonly<ComboboxProps<Value>>) {
  const { value, options, onChange, placeholder = 'Escolha', className, searchLabel, listLabel, empty, status, announcement, onRetry, chosenLabel, onSearch, searched = false, ...field } = props
  const [open, setOpen] = useState(false)
  const statusId = useId()
  const searchField = useRef<HTMLInputElement>(null)
  const chosen = options.find((option) => option.value === value)
  const text = chosen?.label ?? chosenLabel

  const show = (next: boolean) => {
    setOpen(next)
    if (!next) onSearch?.('')
  }

  // Reads the label here, and not from the `keywords` of cmdk, which keeps the first ones when a label changes with the list open.
  // All found are worth the same, so they keep the order of the options
  const score = (item: string, search: string) =>
    options.some((option) => toItem(option.value) === item && matches(option, search)) ? 1 : 0

  // As a native select, which Radix does not do in a popover
  const openWithArrows = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    show(true)
  }

  return (
    // Modal, so a tap outside only closes the list, without pressing what is under it
    <PopoverPrimitive.Root modal open={open} onOpenChange={show}>
      <PopoverPrimitive.Trigger
        type="button"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role, jsx-a11y/role-has-required-aria-props -- a native field has no search; Radix adds aria-controls and aria-expanded
        role="combobox"
        onKeyDown={openWithArrows}
        className={cn(choiceFieldStyles, !text && 'text-muted', className)}
        {...field}
      >
        <span className={choiceTextStyles}>{text ?? placeholder}</span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          sideOffset={4}
          collisionPadding={16}
          aria-label={listLabel}
          className={cn(choiceListStyles, 'w-[max(var(--radix-popover-trigger-width),16rem)] max-w-[calc(100vw-2rem)]')}
        >
          <Command
            label={searchLabel}
            filter={score}
            shouldFilter={!searched}
            defaultValue={chosen && toItem(chosen.value)}
            className="flex max-h-[min(20rem,var(--radix-popover-content-available-height))] flex-col"
          >
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Search className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
              <Command.Input
                ref={searchField}
                placeholder={searchLabel}
                maxLength={MAX_SEARCH}
                aria-describedby={status ? statusId : undefined}
                onValueChange={onSearch}
                className="h-11 w-full min-w-0 bg-transparent text-base text-ink placeholder:text-muted focus:outline-none"
              />
            </div>
            {/* Always there, so a screen reader hears that nothing was found */}
            <div aria-live="polite" aria-atomic="true">
              {status ? (
                <p id={statusId} className="px-4 py-3 text-sm text-muted">
                  {status}
                </p>
              ) : (
                <Command.Empty className="px-4 py-3 text-sm text-muted">{empty}</Command.Empty>
              )}
              {announcement && <p className="sr-only">{announcement}</p>}
            </div>
            {onRetry && (
              <div className="px-4 pb-3">
                <Button
                  variant="outline"
                  // cmdk takes the Enter pressed anywhere inside it to choose an option
                  onKeyDown={(event) => event.stopPropagation()}
                  onClick={() => {
                    // The button goes away while it loads
                    searchField.current?.focus()
                    onRetry()
                  }}
                >
                  Tentar novamente
                </Button>
              </div>
            )}
            <Command.List label={listLabel} className="min-h-0 overflow-y-auto p-1 empty:p-0">
              {options.map((option) => (
                <Command.Item
                  key={option.value}
                  value={toItem(option.value)}
                  // cmdk says as selected the one the arrows are on
                  aria-checked={option.value === value}
                  onSelect={() => {
                    onChange(option.value)
                    show(false)
                  }}
                  className={cn(choiceItemStyles, 'data-[selected=true]:bg-subtle data-[selected=true]:ring-2 data-[selected=true]:ring-inset data-[selected=true]:ring-primary')}
                >
                  <span className="min-w-0 break-words">{option.label}</span>
                  {option.value === value && <Check className="absolute right-3 h-4 w-4 text-primary" aria-hidden="true" />}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
