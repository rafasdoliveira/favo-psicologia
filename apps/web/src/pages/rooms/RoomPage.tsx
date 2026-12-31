import { Link, useParams, useSearchParams } from 'react-router-dom'
import { aboutRoom, addressText, formatAmount, freeText, ROOM_MESSAGES, roomName } from '@favo/shared'
import type { RoomToRent } from '@favo/shared'
import { BackLink } from '@/components/BackLink'
import { LoadFailure } from '@/components/LoadFailure'
import { buttonStyles } from '@/components/ui/index'
import { useRoomToRentQuery } from '@/hooks/queries/useRooms'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { useFocusWhenGone } from '@/hooks/useFocusWhenGone'
import { ApiRequestError } from '@/lib/api'
import { useWideScreen } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { Gallery } from './Gallery'
import { readSearch, roomPath, ROOMS } from './search'

/** `/rooms/:id`: one room, with the search it came from in the address (SPEC-035, AC-9 to AC-11, AC-13). */
export function RoomPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const query = useRoomToRentQuery(id)
  const { city, neighbourhood } = readSearch(params)
  const where = neighbourhood ?? city
  const search = params.size > 0 ? `${ROOMS}?${params}` : ROOMS
  // Gone since it was read: what is on the screen is old
  if (query.error instanceof ApiRequestError && query.error.status === 404) {
    return (
      <div className="space-y-5">
        <h1 className="page-title">{ROOM_MESSAGES.gone}</h1>
        <Link to={search} className={buttonStyles()}>
          Voltar para a busca
        </Link>
      </div>
    )
  }
  return (
    <div className="space-y-5 lg:space-y-6">
      <BackLink to={search}>{where ? `Salas em ${where}` : 'Salas'}</BackLink>
      {query.data ? (
        <Details room={query.data} />
      ) : (
        <>
          <h1 className="page-title">Sala</h1>
          {query.isError ? <LoadFailure onRetry={() => void query.refetch()} /> : <p className="text-sm text-muted">Carregando...</p>}
        </>
      )}
    </div>
  )
}

function Details({ room }: Readonly<{ room: RoomToRent }>) {
  const [params] = useSearchParams()
  const keepFocus = useFocusWhenGone<HTMLAnchorElement>()
  const ask = useDrawerLink(`${roomPath(room.id)}/request?${params}`)
  const { hourlyPrice, shiftPrice } = room
  const wide = useWideScreen()
  const gallery = room.photos.length > 0 && <Gallery room={room} />
  // The hour first; a room without its price is known by the one of the shift
  const [main, other] = [hourlyPrice && `${formatAmount(hourlyPrice)} por hora`, shiftPrice && `${formatAmount(shiftPrice)} por turno de 4 horas`].filter(Boolean)
  return (
    <>
      {!wide && gallery}
      <div className="[overflow-wrap:anywhere]">
        <h1 className="page-title">{roomName(room)}</h1>
        <p className="mt-1 text-base text-muted">{addressText(room)}</p>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-8">
        <div className="min-w-0 space-y-4">
          {wide && gallery}
          <p className="text-base text-body">{aboutRoom(room)}</p>
        </div>
        <div className="space-y-4">
          <section aria-label="Valor e horários livres" className="space-y-3 rounded-xl bg-primary-soft p-4 lg:p-5">
            <div>
              <p className="text-xl font-bold text-ink">{main}</p>
              {other && <p className="text-base text-body">{other}.</p>}
            </div>
            <p className="text-base text-body">{freeText(room.free)}</p>
            {room.requested ? (
              <p className="text-base font-semibold text-ink">Pedido esperando resposta</p>
            ) : (
              <Link {...ask} ref={keepFocus} className={cn(buttonStyles(), 'max-lg:w-full')}>
                Tenho interesse
              </Link>
            )}
          </section>
          <section aria-label="O combinado é entre vocês" className="rounded-xl bg-canvas p-4 lg:p-5">
            <h2 className="text-lg font-bold text-ink">O combinado é entre vocês</h2>
            <p className="mt-1 text-base text-body">O Favo mostra a sala e leva o seu pedido. Preço, contrato e pagamento são com quem aluga.</p>
          </section>
        </div>
      </div>
    </>
  )
}
