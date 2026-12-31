import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  addMonths,
  amountOrigin,
  CHARGE_LABELS,
  CHARGES,
  formatAmount,
  isRealDate,
  minutesBetween,
  parseFee,
  proposedAmount,
  RENTAL_MESSAGES,
  rentalDates,
  SHIFT_LABELS,
  SHIFT_TIMES,
  SHIFTS,
  saoPauloParts,
  takenText,
  todayInSaoPaulo,
  totalAmount,
  typedAmount,
  typedFee,
} from '@favo/shared'
import type { Charge, RentalSummary, RentalTaken, Room, Shift } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { CheckField } from '@/components/ui/check-field'
import { DatePicker } from '@/components/ui/date-picker'
import { Button } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { pageBehind, useDrawerExit } from '@/hooks/useDrawerRoute'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { ApiRequestError } from '@/lib/api'
import { optionsOf } from '@/pages/care/form-shell'
import { ChoiceField, type Fields } from '@/pages/schedule/form-parts'
import { PAIR } from './parts'

/** The ways out of a rental: as it was or, after saving, to the occupation at its day when it was opened from there. */
export function useRentalExit() {
  const { close, leaveTo } = useDrawerExit('/clinic')
  const behind = pageBehind(useLocation(), '/clinic')
  const wide = useWideScreen()
  const showInOccupation = ({ start, roomId }: Pick<RentalSummary, 'start' | 'roomId'>) => {
    const params = new URLSearchParams(behind.search)
    const { date } = saoPauloParts(start)
    // On the phone only one room is on the screen
    const sameRoom = wide || params.get('room') === roomId
    if (behind.pathname !== '/clinic' || (sameRoom && (params.get('date') ?? todayInSaoPaulo()) === date)) return close()
    params.set('date', date)
    if (!wide) params.set('room', roomId)
    leaveTo(`/clinic?${params}`)
  }
  return { close, showInOccupation }
}

/** What a new rental and a change of one have in common, as typed. */
export interface WhenForm {
  roomId: string
  charge: Charge
  date: string
  start: string
  end: string
  shift: Shift | ''
}

/** As the API reads it: only the times or only the shift, by the charge. */
export function whenInput({ roomId, charge, date, start, end, shift }: WhenForm) {
  return { roomId, charge, date, ...(charge === 'shift' ? { shift: shift || null } : { start: start || null, end: end || null }) }
}

/** How long it lasts; null while its times are not whole. */
export function minutesOfForm({ charge, start, end, shift }: WhenForm) {
  const times = charge === 'shift' ? shift && SHIFT_TIMES[shift] : { start, end }
  if (!times || !times.start || !times.end) return null
  const minutes = minutesBetween(times.start, times.end)
  return minutes > 0 ? minutes : null
}

/** The price of a room by the charge; null without one. */
export const priceOf = (room: Room | undefined, charge: Charge) => (charge === 'shift' ? room?.shiftPrice : room?.hourlyPrice) ?? null

/** What the room costs for that time; null while it cannot be known. */
export function proposalOf(form: WhenForm, room: Room | undefined) {
  const minutes = minutesOfForm(form)
  return room && minutes && isRealDate(form.date) ? proposedAmount(room, form.charge, minutes) : null
}

interface WhenFieldsProps {
  form: WhenForm
  fields: Fields
  rooms: Room[]
  dateLabel?: string
  dateHint?: string
  onChange: (changes: Partial<WhenForm>) => void
}

export function WhenFields({ form, fields, rooms, dateLabel = 'Data', dateHint, onChange }: Readonly<WhenFieldsProps>) {
  return (
    <>
      <div className={PAIR}>
        <ChoiceField label="Sala" error={fields.roomId}>
          {(props) => <Select {...props} value={form.roomId} options={rooms.map(({ id, name }) => ({ value: id, label: name }))} onChange={(roomId) => onChange({ roomId })} />}
        </ChoiceField>
        <ChoiceField label="Cobrança" error={fields.charge}>
          {(props) => <Select {...props} value={form.charge} options={optionsOf(CHARGES, CHARGE_LABELS)} onChange={(charge) => onChange({ charge })} />}
        </ChoiceField>
      </div>
      <ChoiceField label={dateLabel} error={fields.date} hint={dateHint}>
        {(props) => <DatePicker {...props} label={dateLabel} value={form.date} onChange={(date) => onChange({ date })} />}
      </ChoiceField>
      {form.charge === 'shift' ? (
        <ChoiceField label="Turno" error={fields.shift}>
          {(props) => <Select {...props} value={form.shift} options={optionsOf(SHIFTS, SHIFT_LABELS)} onChange={(shift) => onChange({ shift })} />}
        </ChoiceField>
      ) : (
        <div className={PAIR}>
          <TextField label="Início" type="time" value={form.start} onChange={(event) => onChange({ start: event.target.value })} error={fields.start} />
          <TextField label="Fim" type="time" value={form.end} onChange={(event) => onChange({ end: event.target.value })} error={fields.end} />
        </div>
      )}
    </>
  )
}

/** What will be charged and where it comes from. Always on the page, even with nothing to say, so what comes into it is read. */
export function AmountBox({ amount, text }: Readonly<{ amount?: string; text?: string }>) {
  return (
    <output className={amount ? 'block rounded-xl bg-canvas p-4 lg:p-5' : 'sr-only'}>
      {amount && <span className="block text-lg font-bold text-ink">{amount}</span>}
      {text && <span className="mt-1 block text-base text-body">{text}</span>}
    </output>
  )
}

interface AmountFieldProps {
  value: string
  error?: string
  form: WhenForm
  room: Room | undefined
  /** It is charged for each one of a series. */
  each?: boolean
  onChange: (amount: string) => void
}

export function AmountField({ value, error, form, room, each, onChange }: Readonly<AmountFieldProps>) {
  const noPrice = room && priceOf(room, form.charge) === null
  const hints = [each && RENTAL_MESSAGES.each, noPrice && `A sala não tem valor ${CHARGE_LABELS[form.charge].toLowerCase()}. Informe quanto cobrar.`].filter(Boolean)
  return (
    <TextField
      label="Valor"
      inputMode="decimal"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error}
      hint={hints.join(' ') || undefined}
      autoComplete="off"
    />
  )
}

/** What stands in the way, in the refusal of a room already taken; null for any other failure. */
function takenIn(error: unknown) {
  const taken = error instanceof ApiRequestError && error.status === 409 ? (error.body as Partial<RentalTaken>).taken : undefined
  return taken ?? null
}

/** The refusal of a room already taken, which stays on the screen until the time or the room changes. */
export function useTaken() {
  const [refusal, setRefusal] = useState<{ taken: RentalTaken['taken'] | null; count: number }>({ taken: null, count: 0 })
  return {
    ...refusal,
    clear: () => setRefusal(({ count }) => ({ taken: null, count })),
    /** If this failure was one. */
    refused: (error: unknown) => {
      const taken = takenIn(error)
      setRefusal(({ count }) => ({ taken, count: count + 1 }))
      return taken !== null
    },
  }
}

interface TakenNoticeProps {
  taken: RentalTaken['taken'] | null
  /** How many refusals there were: each one is announced, also with the same text. */
  count: number
  onUse: (roomId: string) => void
}

/** Always on the page, to say that the room was changed after the warning is gone. */
export function TakenNotice({ taken, count, onUse }: Readonly<TakenNoticeProps>) {
  const [used, setUsed] = useState({ room: '', count })
  const use = ({ id, name }: { id: string; name: string }) => {
    setUsed({ room: name, count })
    onUse(id)
  }
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {used.room && used.count === count && RENTAL_MESSAGES.used(used.room)}
      </p>
      {taken && <TakenAlert key={count} taken={taken} onUse={use} />}
    </>
  )
}

/** Nothing saves over it: the way out is another time or the room that is free (AC-12 to AC-14). */
function TakenAlert({ taken, onUse }: Readonly<{ taken: RentalTaken['taken']; onUse: (room: { id: string; name: string }) => void }>) {
  const { roomName, dates, of, free } = taken
  const text = takenText(taken)
  const box = useRef<HTMLDivElement>(null)
  // At the end of a form that may be longer than the screen
  useEffect(() => box.current?.scrollIntoView?.({ block: 'nearest' }), [taken])
  return (
    <div ref={box} role="alert" className="space-y-2 rounded-xl bg-warning-soft p-4 [overflow-wrap:anywhere] lg:p-5">
      <p className="text-lg font-bold text-warning">{of > 1 ? RENTAL_MESSAGES.takenInDates(roomName, dates, of) : RENTAL_MESSAGES.taken(roomName)}</p>
      {of > 1 ? (
        <>
          <ul className="space-y-1 text-base text-body">
            {text.clashes.map((clash) => (
              <li key={clash}>{clash}</li>
            ))}
          </ul>
          <p className="text-base text-body">{text.free}</p>
        </>
      ) : (
        <p className="text-base text-body">
          {text.clashes.join(' ')}. {text.free}
        </p>
      )}
      {free && (
        <Button
          // Without it, Enter in a field would press this button and not "Salvar"
          type="button"
          variant="soft"
          className="max-w-full"
          onClick={(event) => {
            // The button leaves with what it warned of
            event.currentTarget.closest('form')?.querySelector<HTMLElement>('[type="submit"]')?.focus()
            onUse(free)
          }}
        >
          <span className="truncate">{RENTAL_MESSAGES.use(free.name)}</span>
        </Button>
      )}
    </div>
  )
}

/** "R$ 640,00" of one or of many, as the title of the box. */
export const amountTitle = (amount: string, count: number) => (count > 1 ? `${RENTAL_MESSAGES.count(count)}, ${formatAmount(amount)}` : formatAmount(amount))

// ── Booking ────────────────────────────────────────────────────────────────

/** One rental or one every week, as typed. */
export interface BookForm extends WhenForm {
  repeats: boolean
  until: string
  /** Null while the one of the room is not touched (AC-9). */
  amount: string | null
}

const roomOf = ({ roomId }: WhenForm, rooms: Room[]) => rooms.find(({ id }) => id === roomId)

/** The amount on the screen: the one typed or, until then, what the room costs. */
export const amountOf = (form: BookForm, rooms: Room[]) => form.amount ?? typedFee(proposalOf(form, roomOf(form, rooms)))

export function bookInput(form: BookForm, amount: string) {
  // Asked for but still empty, the last date is refused as one that is not real
  return { ...whenInput(form), amount: parseFee(amount), repeatUntil: form.repeats ? form.until : null }
}

/** Every date it is for, as far as what is typed can say. */
function datesOf({ date, repeats, until }: BookForm) {
  const last = repeats && isRealDate(date) && isRealDate(until) && until <= addMonths(date, 12) ? until : null
  return rentalDates(date, last)
}

interface BookFieldsProps {
  form: BookForm
  fields: Fields
  rooms: Room[]
  taken: ReturnType<typeof useTaken>
  dateLabel?: string
  dateHint?: string
  repeatLabel?: string
  /** Own use costs nothing. */
  charged?: boolean
  onChange: (changes: Partial<BookForm>) => void
}

/** Where, when, how many times and for how much. */
export function BookFields({ form, fields, rooms, taken, dateLabel, dateHint, repeatLabel = 'Repetir toda semana', charged = true, onChange }: Readonly<BookFieldsProps>) {
  const edit = (changes: Partial<BookForm>) => {
    taken.clear()
    onChange(changes)
  }
  const room = roomOf(form, rooms)
  const amount = amountOf(form, rooms)
  return (
    <>
      <WhenFields form={form} fields={fields} rooms={rooms} dateLabel={dateLabel} dateHint={dateHint} onChange={edit} />
      <CheckField label={repeatLabel} checked={form.repeats} onChange={(repeats) => edit({ repeats })} />
      {form.repeats && (
        <ChoiceField label="Repetir até" error={fields.repeatUntil}>
          {(props) => <DatePicker {...props} label="Repetir até" value={form.until} onChange={(until) => edit({ until })} />}
        </ChoiceField>
      )}
      <TakenNotice taken={taken.taken} count={taken.count} onUse={(roomId) => edit({ roomId })} />
      {charged && (
        <>
          <Price form={form} room={room} amount={amount} hidden={taken.taken !== null} />
          <AmountField value={amount} error={fields.amount} form={form} room={room} each={form.repeats} onChange={(typed) => onChange({ amount: typed })} />
        </>
      )}
    </>
  )
}

/** "R$ 90,00": "2 horas a R$ 45,00. Você pode mudar o valor." (AC-7, AC-8); of an amount typed by hand, what the room would cost. */
function Price({ form, room, amount, hidden }: Readonly<{ form: BookForm; room: Room | undefined; amount: string; hidden: boolean }>) {
  const dates = datesOf(form)
  const proposed = proposalOf(form, room)
  const price = priceOf(room, form.charge)
  const minutes = minutesOfForm(form)
  const charged = typedAmount(amount)
  if (hidden || !minutes || !charged) return <AmountBox />
  // Nothing to compare it with, but of a series the total still says what the amount is of
  if (!proposed || !price) return dates.length > 1 ? <AmountBox amount={amountTitle(totalAmount(charged, dates.length), dates.length)} text={`${formatAmount(charged)} cada uma.`} /> : <AmountBox />
  const each = dates.length > 1 ? ' cada uma' : ''
  const text = charged === proposed ? `${amountOrigin(price, form.charge, minutes, dates)} Você pode mudar o valor.` : `Pelo valor da sala, seriam ${formatAmount(proposed)}${each}.`
  return <AmountBox amount={amountTitle(totalAmount(charged, dates.length), dates.length)} text={text} />
}
