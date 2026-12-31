import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { isRealDate, OWN_USE, OWN_USE_LABEL, RENTAL_MESSAGES, rentalSchema, saoPauloParts, todayInSaoPaulo, validate } from '@favo/shared'
import type { RentalInput, RentalSummary, Renter, Room, ValidationResult } from '@favo/shared'
import { Combobox } from '@/components/ui/combobox'
import { Drawer, DrawerBody } from '@/components/ui/drawer'
import { notifySuccess } from '@/components/ui/sonner'
import { useCreateRental } from '@/hooks/mutations/useRentalMutations'
import { useRentersQuery, useRoomsQuery } from '@/hooks/queries/useClinic'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { DrawerRecord } from './DrawerRecord'
import { NoRooms } from './parts'
import { amountOf, BookFields, bookInput, useRentalExit, useTaken, type BookForm } from './rental-form'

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

interface NewForm extends BookForm {
  renterId: string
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

function check(form: NewForm, amount: string): ValidationResult<RentalInput> {
  const own = form.renterId === OWN_USE
  const input = { ...bookInput(form, amount), renterId: form.renterId, ...(own && { amount: null }) }
  const result = validate(rentalSchema, input)
  return result.success ? { success: true, data: input } : result
}

function NewRentalForm({ rooms, renters, onSaved }: Readonly<{ rooms: Room[]; renters: Renter[]; onSaved: (first: RentalSummary) => void }>) {
  const [params] = useSearchParams()
  const { pathname, search } = useLocation()
  const taken = useTaken()
  const { form, change, fields, shell } = useSaveForm({
    initial: () => startOf(params, rooms),
    check: (typed) => check(typed, amountOf(typed, rooms)),
    mutation: useCreateRental(),
    refused: taken.refused,
    onSaved: ({ rentals }) => {
      const [first] = rentals
      const dates = rentals.map(({ start }) => saoPauloParts(start).date)
      notifySuccess(rentals.length > 1 ? RENTAL_MESSAGES.seriesCreated(rentals.length, dates[0], dates[dates.length - 1]) : RENTAL_MESSAGES.created(first.roomName, first.renterName))
      onSaved(first)
    },
  })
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
      <BookFields form={form} fields={fields} rooms={rooms} taken={taken} charged={form.renterId !== OWN_USE} onChange={change} />
    </FormShell>
  )
}
