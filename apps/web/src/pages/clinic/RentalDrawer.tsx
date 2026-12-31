import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AUTH_MESSAGES, formatDateBr, isCharged, periodText, RENTAL_MESSAGES, renterText, saoPauloParts } from '@favo/shared'
import type { ChangeScope, Rental } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Drawer, DrawerBody, DrawerCancel, DrawerFooter, useDrawerState } from '@/components/ui/drawer'
import { Button } from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useCancelRental, useRentalPayment } from '@/hooks/mutations/useRentalMutations'
import { useRentalQuery } from '@/hooks/queries/useRentals'
import { ApiRequestError } from '@/lib/api'
import { readFailure } from '@/pages/schedule/form-parts'
import { feeText } from '@/pages/schedule/format'
import { ChangeRentalDrawer } from './ChangeRentalDrawer'
import { DrawerRecord } from './DrawerRecord'
import { useRentalExit } from './rental-form'

/** `/clinic/rentals/:id`: one rental, to change, cancel or mark as paid (SPEC-034, AC-17 to AC-28). */
export function RentalDrawer() {
  const { id = '' } = useParams()
  const { close, showInOccupation } = useRentalExit()
  const query = useRentalQuery(id)
  const notFound = query.error instanceof ApiRequestError && query.error.status === 404
  return (
    <Drawer title="Locação" onClose={close}>
      <DrawerRecord query={{ data: notFound, isError: query.isError, refetch: query.refetch }} record={query.data} notFound={RENTAL_MESSAGES.notFound}>
        {(rental) => <RentalDetails rental={rental} onClose={close} onChanged={showInOccupation} />}
      </DrawerRecord>
    </Drawer>
  )
}

/** "30/12/2026, das 14:00 às 16:00". */
const whenText = (rental: Rental) => `${formatDateBr(saoPauloParts(rental.start).date)}, das ${periodText(rental)}`

/** The money already received leaves the totals with the rental. */
function paidNotice({ amount, paidOn, seriesId }: Rental) {
  if (seriesId !== null && isCharged(amount)) return ` ${RENTAL_MESSAGES.paidLeavePayments}`
  return paidOn ? ` ${RENTAL_MESSAGES.leavesPayments}` : ''
}

function RentalDetails({ rental, onClose, onChanged }: Readonly<{ rental: Rental; onClose: () => void; onChanged: (rental: Rental) => void }>) {
  const cancel = useCancelRental(rental.id)
  const payment = useRentalPayment(rental.id)
  const busy = cancel.isPending || payment.isPending
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState('')
  const title = useRef<HTMLHeadingElement>(null)
  useDrawerState({ unsaved: false, busy })

  const start = () => {
    dismissNotices()
    setError('')
  }
  const fail = (failure: unknown) => {
    const read = readFailure(failure)
    setError('message' in read ? read.message : AUTH_MESSAGES.unexpected)
  }
  const pay = (paid: boolean) => {
    start()
    payment.mutate(paid, {
      onSuccess: () => {
        notifySuccess(paid ? RENTAL_MESSAGES.paid : RENTAL_MESSAGES.undone)
        // The button that did it gives place to another
        title.current?.focus()
      },
      onError: fail,
    })
  }
  const cancelWith = (scope: ChangeScope) => {
    start()
    cancel.mutate(scope, {
      onSuccess: ({ changed }) => {
        notifySuccess(RENTAL_MESSAGES.cancelled(changed))
        onClose()
      },
      onError: fail,
    })
  }

  const { renterName, roomName, amount, paidOn } = rental
  const scheduled = rental.status === 'scheduled'
  const charged = isCharged(amount)
  return (
    <>
      <DrawerBody>
        <h3 ref={title} tabIndex={-1} className="text-xl font-bold text-ink [overflow-wrap:anywhere] focus:outline-none">
          {renterText(renterName)}
        </h3>
        <dl className="text-base">
          <Line label="Sala" value={roomName} />
          <Line label="Quando" value={whenText(rental)} />
          {!scheduled && <Line label="Situação" value="Cancelada" />}
          {renterName !== null && <Line label="Valor" value={feeText(amount)} />}
          {charged && <Line label="Pagamento" value={paidOn ? `Pago em ${formatDateBr(paidOn)}` : 'Ainda não recebido'} />}
        </dl>
        {scheduled && (
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => {
                start()
                setChanging(true)
              }}
            >
              Mudar horário
            </Button>
            <ConfirmDialog
              title="Cancelar locação"
              question={renterName === null ? 'Cancelar o uso próprio?' : `Cancelar a locação de ${renterName}?`}
              description={`${roomName}, ${whenText(rental)}. O horário volta a ficar livre.${paidNotice(rental)}`}
              pending={busy}
              actions={
                rental.seriesId === null
                  ? [{ label: 'Cancelar locação', danger: true, onConfirm: () => cancelWith('this') }]
                  : [
                      { label: 'Somente esta', danger: true, onConfirm: () => cancelWith('this') },
                      { label: 'Esta e as seguintes', danger: true, onConfirm: () => cancelWith('following') },
                    ]
              }
            />
          </div>
        )}
        {renterName !== null && (
          <section aria-label="Sigilo" className="rounded-xl bg-canvas p-4 lg:p-5">
            <h4 className="text-lg font-bold text-ink">Sigilo</h4>
            <p className="mt-1 text-base text-body [overflow-wrap:anywhere]">Você vê só a locação. Os pacientes de {renterName.split(' ')[0]} não aparecem para a clínica.</p>
          </section>
        )}
      </DrawerBody>
      <DrawerFooter alert={error && <FormAlert takesFocus>{error}</FormAlert>}>
        {scheduled && charged && !paidOn && (
          <Button disabled={busy} onClick={() => pay(true)}>
            {payment.isPending ? 'Salvando...' : 'Marcar como pago'}
          </Button>
        )}
        {scheduled && charged && paidOn && (
          <ConfirmDialog
            title="Desfazer pagamento"
            question="Desfazer pagamento?"
            description="A locação volta a ficar sem pagamento e a data em que foi paga é apagada."
            pending={busy}
            actions={[{ label: 'Desfazer pagamento', onConfirm: () => pay(false) }]}
          />
        )}
        <DrawerCancel disabled={busy}>Fechar</DrawerCancel>
      </DrawerFooter>
      {changing && <ChangeRentalDrawer rental={rental} onSaved={onChanged} onClose={() => setChanging(false)} />}
    </>
  )
}

function Line({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 border-b border-line py-3 lg:grid-cols-[8.5rem_minmax(0,1fr)]">
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink [overflow-wrap:anywhere]">{value}</dd>
    </div>
  )
}
