import { Link, useLocation, useSearchParams } from 'react-router-dom'
import {
  addMonths,
  amountOrigin,
  formatAmount,
  isRealDate,
  OWN_USE,
  OWN_USE_LABEL,
  parseFee,
  RENTAL_MESSAGES,
  rentalDates,
  rentalSchema,
  saoPauloParts,
  todayInSaoPaulo,
  totalAmount,
  typedAmount,
  typedFee,
  validate,
} from '@favo/shared'
import type { RentalInput, RentalSummary, Renter, Room, ValidationResult } from '@favo/shared'
import { CheckField } from '@/components/ui/check-field'
import { Combobox } from '@/components/ui/combobox'
import { DatePicker } from '@/components/ui/date-picker'
import { Drawer, DrawerBody } from '@/components/ui/drawer'
import { notifySuccess } from '@/components/ui/sonner'
import { useCreateRental } from '@/hooks/mutations/useRentalMutations'
import { useRentersQuery, useRoomsQuery } from '@/hooks/queries/useClinic'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { DrawerRecord } from './DrawerRecord'
import { NoRooms } from './parts'
import { AmountBox, AmountField, amountTitle, minutesOfForm, priceOf, proposalOf, TakenNotice, useRentalExit, useTaken, WhenFields, whenInput, type WhenForm } from './rental-form'

/** `/clinic/rentals/new`, over the page it was opened from; the room, the date and the time may come in the address (SPEC-034, AC-5 to AC-14). */
export function NewRentalDrawer() {
  const { close, showInOccupation } = useRentalExit()
  const rooms = useRoomsQuery()
  const renters = useRentersQuery()
  const failed = [rooms, renters].filter((query) => query.isError)
  const both = rooms.data && renters.data && { rooms: rooms.data.rooms.filter((room) => !room.outOfUse), renters: renters.data.renters }
  return (
    <Drawer title="Locar sala" onClose={close}>
      <DrawerRecord query={{ data: both, isError: failed.length > 0, refetch: () => failed.forEach((query) => void query.refetch()) }} record={both} notFound="">
        {(loaded) =>
          loaded.rooms.length > 0 ? (
            <NewRentalForm {...loaded} onSaved={showInOccupation} />
          ) : (
            <DrawerBody>
              <NoRooms />
            </DrawerBody>
          )
        }
      </DrawerRecord>
    </Drawer>
  )
}

interface NewForm extends WhenForm {
  renterId: string
  repeats: boolean
  until: string
  /** Null while the one of the room is not touched (AC-9). */
  amount: string | null
}

const isTime = (time: string | null) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time ?? '')

function startOf(params: URLSearchParams, rooms: Room[]): NewForm {
  const [roomId, date, start, end] = ['room', 'date', 'start', 'end'].map((name) => params.get(name) ?? '')
  const only = rooms.length === 1 ? rooms[0].id : ''
  return {
    renterId: '',
    roomId: rooms.some(({ id }) => id === roomId) ? roomId : only,
    charge: 'hour',
    date: isRealDate(date) ? date : todayInSaoPaulo(),
    start: isTime(start) ? start : '',
    end: isTime(end) ? end : '',
    shift: '',
    repeats: false,
    until: '',
    amount: null,
  }
}

/** Every date it is for, as far as what is typed can say. */
function datesOf({ date, repeats, until }: NewForm) {
  const last = repeats && isRealDate(date) && isRealDate(until) && until <= addMonths(date, 12) ? until : null
  return rentalDates(date, last)
}

function check(form: NewForm, amount: string): ValidationResult<RentalInput> {
  const own = form.renterId === OWN_USE
  const input = {
    ...whenInput(form),
    renterId: form.renterId,
    amount: own ? null : parseFee(amount),
    // Asked for but still empty, it is refused as a date that is not real
    repeatUntil: form.repeats ? form.until : null,
  }
  const result = validate(rentalSchema, input)
  return result.success ? { success: true, data: input } : result
}

function NewRentalForm({ rooms, renters, onSaved }: Readonly<{ rooms: Room[]; renters: Renter[]; onSaved: (first: RentalSummary) => void }>) {
  const [params] = useSearchParams()
  const { pathname, search } = useLocation()
  const { taken, count, refused, clear } = useTaken()
  const roomOf = ({ roomId }: WhenForm) => rooms.find(({ id }) => id === roomId)
  const amountOf = (typed: NewForm) => typed.amount ?? typedFee(proposalOf(typed, roomOf(typed)))
  const { form, change, fields, shell } = useSaveForm({
    initial: () => startOf(params, rooms),
    check: (typed) => check(typed, amountOf(typed)),
    mutation: useCreateRental(),
    refused,
    onSaved: ({ rentals }) => {
      const [first] = rentals
      const dates = rentals.map(({ start }) => saoPauloParts(start).date)
      notifySuccess(rentals.length > 1 ? RENTAL_MESSAGES.seriesCreated(rentals.length, dates[0], dates[dates.length - 1]) : RENTAL_MESSAGES.created(first.roomName, first.renterName))
      onSaved(first)
    },
  })
  const edit = (changes: Partial<NewForm>) => {
    clear()
    change(changes)
  }
  const own = form.renterId === OWN_USE
  const amount = amountOf(form)
  return (
    <FormShell submitLabel="Salvar" {...shell}>
      <div className="space-y-2">
        <ChoiceField label="Locatário" error={fields.renterId}>
          {(props) => (
            <Combobox
              {...props}
              value={form.renterId}
              options={[{ value: OWN_USE, label: OWN_USE_LABEL }, ...renters.map(({ id, name }) => ({ value: id, label: name }))]}
              searchLabel="Buscar locatário"
              listLabel="Locatários"
              empty="Nenhum locatário encontrado."
              onChange={(renterId) => change({ renterId })}
            />
          )}
        </ChoiceField>
        {renters.length === 0 && (
          <Link to="/clinic/renters/new" state={{ backTo: `${pathname}${search}` }} className="inline-block text-base font-semibold text-link hover:underline">
            Cadastrar locatário
          </Link>
        )}
      </div>
      <WhenFields form={form} fields={fields} rooms={rooms} onChange={edit} />
      <CheckField label="Repetir toda semana" checked={form.repeats} onChange={(repeats) => edit({ repeats })} />
      {form.repeats && (
        <ChoiceField label="Repetir até" error={fields.repeatUntil}>
          {(props) => <DatePicker {...props} label="Repetir até" value={form.until} onChange={(until) => edit({ until })} />}
        </ChoiceField>
      )}
      <TakenNotice taken={taken} count={count} onUse={(roomId) => edit({ roomId })} />
      {!own && (
        <>
          <Price form={form} room={roomOf(form)} amount={amount} hidden={taken !== null} />
          <AmountField value={amount} error={fields.amount} form={form} room={roomOf(form)} each={form.repeats} onChange={(typed) => change({ amount: typed })} />
        </>
      )}
    </FormShell>
  )
}

/** "R$ 90,00": "2 horas a R$ 45,00. Você pode mudar o valor." (AC-7, AC-8); of an amount typed by hand, what the room would cost. */
function Price({ form, room, amount, hidden }: Readonly<{ form: NewForm; room: Room | undefined; amount: string; hidden: boolean }>) {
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
