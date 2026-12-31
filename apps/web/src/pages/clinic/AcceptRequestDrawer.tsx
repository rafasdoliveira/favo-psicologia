import { useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { acceptText, everyText, firstDateOf, formatPhone, isRealDate, RENTAL_MESSAGES, requestAcceptSchema, requestedText, ROOM_MESSAGES, todayInSaoPaulo, validate, weekdayOf } from '@favo/shared'
import type { ReceivedRequest, RequestAcceptInput, Room, ValidationResult } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Drawer, DrawerBody, DrawerCancel, DrawerFooter, READ_FIRST, useDrawerState } from '@/components/ui/drawer'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useAcceptRequest, useDeclineRequest } from '@/hooks/mutations/useRoomMutations'
import { useRoomsQuery } from '@/hooks/queries/useClinic'
import { useRequestsQuery } from '@/hooks/queries/useRooms'
import { pageBehind, useDrawerExit } from '@/hooks/useDrawerRoute'
import { readPosition } from '@/lib/page-param'
import { failureOf } from '@/pages/account/failure'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { DrawerRecord } from './DrawerRecord'
import { NoRooms } from './parts'
import { amountOf, BookFields, bookInput, useTaken, type BookForm } from './rental-form'

const REQUESTS = '/clinic/requests'

/** `/clinic/requests/:id`, over the page of the list it is in (SPEC-035, AC-19 to AC-24). */
export function AcceptRequestDrawer() {
  const { id } = useParams()
  const { close, leaveTo } = useDrawerExit(REQUESTS)
  const behind = pageBehind(useLocation(), REQUESTS)
  const requests = useRequestsQuery(readPosition(new URLSearchParams(behind.search)))
  const rooms = useRoomsQuery()
  const failed = [requests, rooms].filter((query) => query.isError)
  const listed = requests.data?.requests.find((one) => one.id === id)
  // A newer request may push this one to another page of the list while the form is being filled in
  const [kept, keep] = useState(listed)
  if (listed && listed !== kept) keep(listed)
  const request = listed ?? (kept?.id === id ? kept : undefined)
  const both = request && rooms.data && { request, rooms: rooms.data.rooms.filter((room) => !room.outOfUse) }
  return (
    <Drawer title="Aceitar pedido" onClose={close}>
      <DrawerRecord
        query={{ data: requests.data && rooms.data, isError: failed.length > 0, refetch: () => failed.forEach((query) => void query.refetch()) }}
        record={both}
        notFound={ROOM_MESSAGES.requestNotFound}
      >
        {(loaded) => <Answer {...loaded} onAnswered={() => leaveTo(REQUESTS)} />}
      </DrawerRecord>
    </Drawer>
  )
}

interface AnswerProps {
  request: ReceivedRequest
  rooms: Room[]
  onAnswered: () => void
}

function Answer(props: Readonly<AnswerProps>) {
  if (props.request.status !== 'waiting') {
    return (
      <DrawerBody>
        <FormAlert>{ROOM_MESSAGES.alreadyAnswered}</FormAlert>
      </DrawerBody>
    )
  }
  return props.rooms.length > 0 ? <AcceptForm {...props} /> : <WithoutRooms {...props} />
}

function startOf(request: ReceivedRequest, rooms: Room[]): BookForm {
  return {
    roomId: rooms.some(({ id }) => id === request.roomId) ? request.roomId : '',
    charge: 'shift',
    date: request.weekday === null ? request.startsOn : firstDateOf({ ...request, startsOn: [request.startsOn, todayInSaoPaulo()].sort()[1] }),
    start: '',
    end: '',
    shift: request.shift,
    repeats: request.weekday !== null,
    until: '',
    amount: null,
  }
}

function check(form: BookForm, amount: string): ValidationResult<RequestAcceptInput> {
  const input = bookInput(form, amount)
  const result = validate(requestAcceptSchema, input)
  return result.success ? { success: true, data: input } : result
}

function AcceptForm({ request, rooms, onAnswered }: Readonly<AnswerProps>) {
  const taken = useTaken()
  const decline = useDeclineRequest(request.id)
  const { form, change, fields, shell } = useSaveForm({
    initial: () => startOf(request, rooms),
    check: (typed) => check(typed, amountOf(typed, rooms)),
    mutation: useAcceptRequest(request.id),
    refused: taken.refused,
    busy: decline.isPending,
    onSaved: ({ rentals: [first] }) => {
      notifySuccess(RENTAL_MESSAGES.created(first.roomName, first.renterName))
      onAnswered()
    },
  })
  return (
    <FormShell submitLabel="Aceitar e locar" {...shell} pendingLabel={decline.isPending ? 'Recusando...' : undefined}>
      <Asked request={request} />
      {!rooms.some(({ id }) => id === request.roomId) && <p className="text-base text-body [overflow-wrap:anywhere]">{ROOM_MESSAGES.roomOutOfUse(request.roomName)}</p>}
      <BookFields
        form={form}
        fields={fields}
        rooms={rooms}
        taken={taken}
        dateLabel="Começa em"
        dateHint={isRealDate(form.date) && form.date < todayInSaoPaulo() ? ROOM_MESSAGES.past : undefined}
        repeatLabel={isRealDate(form.date) ? `Repetir ${everyText(weekdayOf(form.date)).toLowerCase()}` : undefined}
        onChange={change}
      />
      <p className="text-base text-body [overflow-wrap:anywhere]">{acceptText(request)}</p>
      <Decline name={request.name} decline={decline} disabled={shell.pending} onDeclined={onAnswered} />
    </FormShell>
  )
}

/** Nothing to book: who asked can still be read and refused. */
function WithoutRooms({ request, onAnswered }: Readonly<AnswerProps>) {
  const decline = useDeclineRequest(request.id)
  useDrawerState({ unsaved: false, busy: decline.isPending })
  return (
    <>
      <DrawerBody>
        <Asked request={request} />
        <NoRooms />
        <Decline name={request.name} decline={decline} disabled={false} onDeclined={onAnswered} />
      </DrawerBody>
      <DrawerFooter>
        <DrawerCancel disabled={decline.isPending}>Fechar</DrawerCancel>
      </DrawerFooter>
    </>
  )
}

/** Who asks, for what, and the message. */
function Asked({ request }: Readonly<{ request: ReceivedRequest }>) {
  const { name, crp, phone, message, roomName } = request
  return (
    <>
      <div className="[overflow-wrap:anywhere]">
        <h3 {...READ_FIRST} className="text-xl font-bold text-ink focus:outline-none">
          {name}
        </h3>
        <p className="mt-1 text-base text-body">
          CRP {crp}. {formatPhone(phone)}
        </p>
        <p className="mt-1 text-base text-body">
          {roomName}. {requestedText(request)}.
        </p>
      </div>
      {message && (
        <section aria-label="Mensagem" className="rounded-xl bg-canvas p-4 [overflow-wrap:anywhere] lg:p-5">
          <h4 className="text-lg font-bold text-ink">Mensagem</h4>
          <p className="mt-1 whitespace-pre-line text-base text-body">{message}</p>
        </section>
      )}
    </>
  )
}

interface DeclineProps {
  name: string
  decline: ReturnType<typeof useDeclineRequest>
  disabled: boolean
  onDeclined: () => void
}

function Decline({ name, decline, disabled, onDeclined }: Readonly<DeclineProps>) {
  const [error, setError] = useState('')
  const send = () => {
    dismissNotices()
    setError('')
    decline.mutate(undefined, {
      onSuccess: () => {
        notifySuccess(ROOM_MESSAGES.declined)
        onDeclined()
      },
      onError: (failure) => setError(failureOf(failure).message),
    })
  }
  return (
    <div className="space-y-3">
      {error && <FormAlert takesFocus>{error}</FormAlert>}
      <ConfirmDialog
        title="Recusar pedido"
        question={`Recusar o pedido de ${name}?`}
        description={`${name.split(' ')[0]} fica sabendo em Minhas locações. A resposta não pode ser mudada depois.`}
        pending={disabled || decline.isPending}
        actions={[{ label: 'Recusar pedido', danger: true, onConfirm: send }]}
      />
    </div>
  )
}
