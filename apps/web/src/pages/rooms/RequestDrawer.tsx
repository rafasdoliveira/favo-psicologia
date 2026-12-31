import { useParams, useSearchParams } from 'react-router-dom'
import { addDays, everyText, firstDateOf, formatDateBr, formatPhone, isRealDate, ROOM_MESSAGES, roomRequestSchema, SHIFT_NAMES, SHIFT_TIMES, SHIFTS, todayInSaoPaulo, validate, WEEKDAYS } from '@favo/shared'
import type { RoomRequestInput, RoomToRent, Shift, ValidationResult } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Drawer } from '@/components/ui/drawer'
import { Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { notifySuccess } from '@/components/ui/sonner'
import { useAskForRoom } from '@/hooks/mutations/useRoomMutations'
import { useMyAccountQuery } from '@/hooks/queries/useMyAccount'
import { useRoomToRentQuery } from '@/hooks/queries/useRooms'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { ApiRequestError } from '@/lib/api'
import { FormShell, optionsOf, useSaveForm } from '@/pages/care/form-shell'
import { DrawerRecord } from '@/pages/clinic/DrawerRecord'
import { PAIR } from '@/pages/clinic/parts'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { readSearch, roomPath } from './search'

const ONCE = 'once'
const DAYS = [...WEEKDAYS.map(({ weekday }) => ({ value: String(weekday), label: everyText(weekday) })), { value: ONCE, label: 'Um dia só' }]

/** `/rooms/:id/request`, over the room (SPEC-035, AC-12 to AC-17). */
export function RequestDrawer() {
  const { id = '' } = useParams()
  const { close, leaveTo } = useDrawerExit(roomPath(id))
  const query = useRoomToRentQuery(id)
  const gone = query.error instanceof ApiRequestError && query.error.status === 404
  return (
    <Drawer title="Tenho interesse" onClose={close}>
      <DrawerRecord query={{ data: gone, isError: query.isError, refetch: query.refetch }} record={query.data} notFound={ROOM_MESSAGES.gone}>
        {(room) => <RequestForm room={room} onSaved={() => leaveTo(roomPath(id))} />}
      </DrawerRecord>
    </Drawer>
  )
}

interface RequestFormState {
  /** The number of the weekday, "Um dia só" or, not chosen yet, nothing. */
  day: string
  shift: Shift | ''
  /** Null while the one proposed is not touched. */
  startsOn: string | null
  phone: string
  message: string
}

/** The first time a week ahead: in time to be answered. */
const proposedDate = (day: string) => firstDateOf({ weekday: Number(day) || null, startsOn: addDays(todayInSaoPaulo(), 7) })
const dateOf = ({ day, startsOn }: RequestFormState) => startsOn ?? (day ? proposedDate(day) : '')

/** What was looked for or, of what was not, the first free shift of the room. */
function startOf(room: RoomToRent, params: URLSearchParams): RequestFormState {
  const { weekday, shift } = readSearch(params)
  const free = room.free.find((day) => (!weekday || day.weekday === weekday) && (!shift || day.shifts.includes(shift)))
  return { day: String(weekday ?? free?.weekday ?? ''), shift: shift ?? free?.shifts[0] ?? '', startsOn: null, phone: room.phone ? formatPhone(room.phone) : '', message: '' }
}

function check(form: RequestFormState): ValidationResult<RoomRequestInput> {
  const { day, shift, phone, message } = form
  // Not chosen, it is refused as a day that does not exist
  return validate(roomRequestSchema, { weekday: day === ONCE ? null : Number(day), shift, startsOn: dateOf(form), phone, message })
}

function RequestForm({ room, onSaved }: Readonly<{ room: RoomToRent; onSaved: () => void }>) {
  const [params] = useSearchParams()
  const account = useMyAccountQuery()
  const { form, change, fields, shell } = useSaveForm({
    initial: () => startOf(room, params),
    check,
    mutation: useAskForRoom(room.id),
    onSaved: () => {
      notifySuccess(ROOM_MESSAGES.sent(room.placeName))
      onSaved()
    },
  })
  const date = dateOf(form)
  const weekday = Number(form.day) || null
  const first = weekday && isRealDate(date) ? firstDateOf({ weekday, startsOn: date }) : date
  const busyShift = weekday && form.shift && !room.free.some((day) => day.weekday === weekday && day.shifts.includes(form.shift as Shift))
  const shiftHint = form.shift && [`Das ${SHIFT_TIMES[form.shift].start} às ${SHIFT_TIMES[form.shift].end}.`, busyShift && ROOM_MESSAGES.notFree].filter(Boolean).join(' ')
  const own = account.data ? [account.data.name, account.data.crp && `CRP ${account.data.crp}`].filter(Boolean).join(', ') : 'Seu nome, seu CRP'
  const dateLabel = form.day === ONCE ? 'Data' : 'A partir de'
  return (
    <FormShell submitLabel="Enviar pedido" pendingLabel="Enviando..." {...shell}>
      <div className={PAIR}>
        <ChoiceField label="Dia" error={fields.weekday}>
          {(props) => (
            <Select
              {...props}
              value={form.day}
              options={DAYS}
              // A single day starts from the date on the screen, and not from another one
              onChange={(day) => change({ day, ...(day === ONCE && date && { startsOn: date }) })}
            />
          )}
        </ChoiceField>
        <ChoiceField label="Turno" error={fields.shift} hint={shiftHint || undefined}>
          {(props) => <Select {...props} value={form.shift} options={optionsOf(SHIFTS, SHIFT_NAMES)} onChange={(shift) => change({ shift })} />}
        </ChoiceField>
      </div>
      <ChoiceField label={dateLabel} error={fields.startsOn} hint={first === date ? undefined : `A primeira vez é ${formatDateBr(first)}.`}>
        {(props) => <DatePicker {...props} label={dateLabel} value={date} onChange={(startsOn) => change({ startsOn })} />}
      </ChoiceField>
      <TextField label="Telefone" type="tel" mask="phone" value={form.phone} onChange={(event) => change({ phone: event.target.value })} error={fields.phone} autoComplete="tel" />
      <ChoiceField label="Mensagem" error={fields.message} hint="Opcional. Não cite pacientes.">
        {(props) => <Textarea {...props} value={form.message} onChange={(event) => change({ message: event.target.value })} rows={4} />}
      </ChoiceField>
      <section aria-label={`O que ${room.placeName} recebe`} className="rounded-xl bg-canvas p-4 [overflow-wrap:anywhere] lg:p-5">
        <h3 className="text-lg font-bold text-ink">O que {room.placeName} recebe</h3>
        <p className="mt-1 text-base text-body">{own}, seu telefone e esta mensagem.</p>
      </section>
    </FormShell>
  )
}
