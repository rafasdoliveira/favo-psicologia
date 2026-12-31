import { useState, type FormEvent } from 'react'
import {
  amountOrigin,
  durationText,
  formatDateBr,
  parseFee,
  periodText,
  RENTAL_MESSAGES,
  rentalChangeSchema,
  renterText,
  saoPauloParts,
  shiftAt,
  typedAmount,
  typedFee,
  validate,
} from '@favo/shared'
import type { Rental, RentalChangeInput, Room, ValidationResult } from '@favo/shared'
import { Drawer } from '@/components/ui/drawer'
import { notifySuccess } from '@/components/ui/sonner'
import { useChangeRental } from '@/hooks/mutations/useRentalMutations'
import { useRoomsQuery } from '@/hooks/queries/useClinic'
import { ApiRequestError } from '@/lib/api'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { SaveQuestion } from '@/pages/schedule/form-parts'
import { feeText } from '@/pages/schedule/format'
import { DrawerRecord } from './DrawerRecord'
import { AmountBox, AmountField, amountTitle, minutesOfForm, priceOf, proposalOf, TakenNotice, useTaken, WhenFields, whenInput, type WhenForm } from './rental-form'

interface ChangeRentalDrawerProps {
  rental: Rental
  /** With the rental as it is now. */
  onSaved: (rental: Rental) => void
  onClose: () => void
}

/** "Mudar horário", over the rental: the room, the charge, the time and, when they change it, the amount (SPEC-034, AC-18 to AC-23). */
export function ChangeRentalDrawer({ rental, onSaved, onClose }: Readonly<ChangeRentalDrawerProps>) {
  const rooms = useRoomsQuery()
  return (
    <Drawer title="Mudar horário" onClose={onClose}>
      <DrawerRecord query={rooms} record={rooms.data?.rooms} notFound="">
        {(all) => <ChangeForm rental={rental} rooms={all.filter((room) => !room.outOfUse || room.id === rental.roomId)} onSaved={onSaved} />}
      </DrawerRecord>
    </Drawer>
  )
}

interface ChangeForm extends WhenForm {
  /** Null while the one proposed is not touched. */
  amount: string | null
}

function startOf({ roomId, charge, start, end }: Rental): ChangeForm {
  const { date, time } = saoPauloParts(start)
  return { roomId, charge, date, start: time, end: saoPauloParts(end).time, shift: (charge === 'shift' && shiftAt(time)) || '', amount: null }
}

const isOutdated = (error: unknown) => error instanceof ApiRequestError && error.status === 409 && error.message === RENTAL_MESSAGES.outdated

function ChangeForm({ rental, rooms, onSaved }: Readonly<{ rental: Rental; rooms: Room[]; onSaved: (rental: Rental) => void }>) {
  // What the form was filled in from: the rental may load again behind it without her seeing it
  const [opened] = useState(rental)
  const [outdated, setOutdated] = useState(false)
  const { taken, count, refused, clear } = useTaken()
  // Valid data waiting for "Somente esta" or "Esta e as seguintes"
  const [unscoped, setUnscoped] = useState<RentalChangeInput | null>(null)
  const roomOf = ({ roomId }: WhenForm) => rooms.find(({ id }) => id === roomId)

  /** What it costs stays while the time it takes and the price of the room do (AC-18, AC-19). */
  const keepsAmount = (form: ChangeForm) => {
    const before = startOf(opened)
    return form.charge === before.charge && minutesOfForm(form) === minutesOfForm(before) && priceOf(roomOf(form), form.charge) === priceOf(roomOf(before), form.charge)
  }
  const amountOf = (form: ChangeForm) => form.amount ?? typedFee(proposalOf(form, roomOf(form)))
  const own = opened.renterName === null

  const check = (form: ChangeForm): ValidationResult<RentalChangeInput> => {
    const amount = keepsAmount(form) ? opened.amount : parseFee(amountOf(form))
    if (!own && amount === null) {
      const rest = validate(rentalChangeSchema, { ...whenInput(form), amount: null, scope: 'this', revision: 1 })
      return { success: false, fields: { ...(rest.success ? {} : rest.fields), amount: RENTAL_MESSAGES.amount } }
    }
    const input = { ...whenInput(form), amount: own ? null : amount, scope: 'this' as const, revision: outdated ? rental.revision : opened.revision }
    const result = validate(rentalChangeSchema, input)
    return result.success ? { success: true, data: input } : result
  }
  const { form, change, fields, send, shell } = useSaveForm({
    initial: () => startOf(opened),
    check,
    mutation: useChangeRental(rental.id),
    refused: (error) => {
      setOutdated((before) => before || isOutdated(error))
      return refused(error)
    },
    onSaved: ({ rental: saved, changed }) => {
      const { start, renterName } = saved
      const { date, time } = saoPauloParts(start)
      const otherDay = date === saoPauloParts(opened.start).date ? undefined : formatDateBr(date).slice(0, 5)
      const moved = changed === 1 && start !== opened.start
      notifySuccess(moved ? RENTAL_MESSAGES.moved(renterName, time, otherDay) : RENTAL_MESSAGES.updated(changed))
      onSaved(saved)
    },
  })
  const edit = (changes: Partial<ChangeForm>) => {
    clear()
    change(changes)
  }
  const submit = (event: FormEvent) => {
    const result = check(form)
    if (opened.seriesId === null || !result.success) return shell.onSubmit(event)
    event.preventDefault()
    setUnscoped(result.data)
  }
  const answer = (scope: RentalChangeInput['scope']) => {
    if (unscoped) void send({ ...unscoped, scope })
    setUnscoped(null)
  }

  return (
    <>
      <FormShell submitLabel="Salvar" {...shell} onSubmit={submit}>
        <p className="text-base font-semibold text-ink [overflow-wrap:anywhere]">{renterText(opened.renterName)}</p>
        {outdated && rental.revision !== opened.revision && <CurrentData rental={rental} />}
        <WhenFields form={form} fields={fields} rooms={rooms} onChange={edit} />
        <TakenNotice taken={taken} count={count} onUse={(roomId) => edit({ roomId })} />
        {!own && <Price hidden={taken !== null} form={form} room={roomOf(form)} amount={amountOf(form)} kept={keepsAmount(form) ? opened.amount : null} />}
        {!own && !keepsAmount(form) && <AmountField value={amountOf(form)} error={fields.amount} form={form} room={roomOf(form)} onChange={(amount) => change({ amount })} />}
      </FormShell>
      {unscoped && (
        <SaveQuestion
          title="Mudar horário"
          description="Esta locação se repete toda semana."
          actions={[
            { label: 'Somente esta', onChoose: () => answer('this') },
            { label: 'Esta e as seguintes', onChoose: () => answer('following') },
          ]}
          back="Voltar"
          onClose={() => setUnscoped(null)}
        />
      )}
    </>
  )
}

interface PriceProps {
  form: ChangeForm
  room: Room | undefined
  amount: string
  /** The amount it already has, when the change leaves it. */
  kept: string | null
  /** While the room is taken, what it costs is not said. */
  hidden: boolean
}

function Price({ form, room, amount, kept, hidden }: Readonly<PriceProps>) {
  const minutes = minutesOfForm(form)
  if (hidden || !minutes) return <AmountBox />
  if (kept !== null) {
    const length = form.charge === 'shift' ? 'continua 1 turno' : `${minutes === 60 ? 'continua' : 'continuam'} ${durationText(minutes)}`
    return <AmountBox amount={feeText(kept)} text={`O valor não muda: ${length}.`} />
  }
  const price = priceOf(room, form.charge)
  const proposed = proposalOf(form, room)
  const charged = typedAmount(amount)
  if (!price || !proposed || !charged) return <AmountBox />
  const text = charged === proposed ? `${amountOrigin(price, form.charge, minutes, [form.date])} Você pode mudar o valor.` : `Pelo valor da sala, seriam ${feeText(proposed)}.`
  return <AmountBox amount={amountTitle(charged, 1)} text={text} />
}

/** The rental as it is now, to decide with it on the screen before saving again (AC-23). */
function CurrentData({ rental }: Readonly<{ rental: Rental }>) {
  return (
    <section aria-label="Dados atuais da locação" className="space-y-1 rounded-xl bg-canvas p-4 text-base text-body [overflow-wrap:anywhere]">
      <h3 className="font-semibold text-ink">Dados atuais da locação</h3>
      <p>
        {rental.roomName}, {formatDateBr(saoPauloParts(rental.start).date)}, das {periodText(rental)}. {rental.renterName !== null && `${feeText(rental.amount)}.`}
      </p>
      <p>Ao salvar, o que está neste formulário substitui estes dados.</p>
    </section>
  )
}
