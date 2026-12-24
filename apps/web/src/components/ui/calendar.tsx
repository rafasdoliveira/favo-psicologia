import { useId, useState, type ChangeEvent } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { DayPicker, type DropdownProps } from 'react-day-picker'
import { ptBR } from 'react-day-picker/locale'
import { todayInSaoPaulo } from '@favo/shared'
import { fromCalendar, toCalendar } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { buttonStyles } from './index'
import { Select } from './select'

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const YEARS_BACK = 10
const YEARS_AHEAD = 5
export const FIRST_YEAR = 1900

interface CalendarProps {
  /** The chosen days, `YYYY-MM-DD`; the two ends when it is a period. */
  chosen: { from?: string; to?: string }
  onChoose: (date: string) => void
  /** The last day that can be chosen. */
  max?: string
  firstYear?: number
}

/** A month to choose a day from, in pt-BR (shadcn/ui Calendar, on react-day-picker). */
export function Calendar({ chosen, onChoose, max, firstYear }: Readonly<CalendarProps>) {
  const today = todayInSaoPaulo()
  const first = chosen.from ?? chosen.to
  const shown = first ?? (max && max < today ? max : today)
  const [month, setMonth] = useState(() => toCalendar(shown))
  const thisYear = Number(today.slice(0, 4))
  // The year of what is chosen is always there, even out of the ones usually offered
  const startYear = Math.min(firstYear ?? thisYear - YEARS_BACK, Number(shown.slice(0, 4)))
  const endYear = Math.max(max ? Number(max.slice(0, 4)) : thisYear + YEARS_AHEAD, Number(shown.slice(0, 4)))

  return (
    <DayPicker
      mode="range"
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- it opens by the person's own click, and the arrows go through the days at once
      autoFocus
      locale={ptBR}
      weekStartsOn={0}
      showOutsideDays
      today={toCalendar(today)}
      month={month}
      onMonthChange={setMonth}
      captionLayout="dropdown"
      // The arrows on both sides of the month also in the order of the Tab key
      navLayout="around"
      startMonth={new Date(startYear, 0)}
      endMonth={max ? toCalendar(max) : new Date(endYear, 11)}
      disabled={max ? { after: toCalendar(max) } : undefined}
      selected={first ? { from: toCalendar(first), to: toCalendar(chosen.to ?? first) } : undefined}
      onSelect={(_range, day) => onChoose(fromCalendar(day))}
      // The locale writes "sab", without the accent
      formatters={{ formatWeekdayName: (date) => WEEKDAYS[date.getDay()] }}
      components={{ MonthsDropdown: MonthSelect, YearsDropdown: YearSelect, Chevron: Arrow }}
      classNames={{
        root: 'p-3',
        month: 'relative',
        month_caption: 'mb-2 flex h-10 items-center px-10',
        dropdowns: 'flex w-full items-center justify-center gap-1',
        button_previous: cn(buttonStyles({ variant: 'ghost', size: 'icon' }), 'absolute left-0 top-0.5 aria-disabled:opacity-50'),
        button_next: cn(buttonStyles({ variant: 'ghost', size: 'icon' }), 'absolute right-0 top-0.5 aria-disabled:opacity-50'),
        month_grid: 'w-full border-collapse',
        weekday: 'h-8 w-10 text-xs font-normal text-muted',
        day: 'p-0 text-center',
        day_button:
          'h-10 w-10 rounded-lg text-sm tabular-nums text-ink hover:bg-subtle focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 disabled:pointer-events-none',
        today: '[&>button]:font-semibold [&>button]:text-primary [&>button]:underline',
        outside: '[&>button]:text-muted',
        disabled: '[&>button]:opacity-50',
        range_start: '[&>button]:bg-primary [&>button]:text-white [&>button]:hover:bg-primary-strong',
        range_end: '[&>button]:bg-primary [&>button]:text-white [&>button]:hover:bg-primary-strong',
        range_middle: '[&>button]:bg-primary-soft [&>button]:text-primary-strong',
      }}
    />
  )
}

function Arrow({ orientation }: Readonly<{ orientation?: 'up' | 'down' | 'left' | 'right' }>) {
  const Icon = orientation === 'left' ? ChevronLeft : orientation === 'right' ? ChevronRight : ChevronDown
  return <Icon className="h-4 w-4" aria-hidden="true" />
}

/** The month or the year of the calendar, in the `Select` of the app in place of the native one. */
function CaptionSelect({ options = [], value, onChange, 'aria-label': label, className }: Readonly<DropdownProps>) {
  const id = useId()
  return (
    <Select
      id={id}
      aria-label={label}
      value={String(value)}
      options={options.filter((option) => !option.disabled).map((option) => ({ value: String(option.value), label: option.label }))}
      // The calendar only reads the value of the event
      onChange={(chosen) => onChange?.({ target: { value: chosen } } as ChangeEvent<HTMLSelectElement>)}
      className={cn('h-10 border-transparent px-2 text-sm capitalize hover:bg-subtle', className)}
    />
  )
}

// Wide enough for "Fevereiro" and "Dezembro" whole
const MonthSelect = (props: DropdownProps) => <CaptionSelect {...props} className="w-[7.25rem]" />
const YearSelect = (props: DropdownProps) => <CaptionSelect {...props} className="w-20" />
