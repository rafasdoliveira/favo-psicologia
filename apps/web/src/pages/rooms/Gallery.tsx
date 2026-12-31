import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { photoAlt } from '@favo/shared'
import type { RoomPhoto, RoomToRent } from '@favo/shared'
import { PhotoImage } from '@/components/PhotoImage'
import { buttonStyles } from '@/components/ui/index'
import { useWideScreen } from '@/hooks/useMediaQuery'

/** The photos of a room and of its place: a large one and the others below it, or one at a time on the phone (SPEC-036, AC-12). */
export function Gallery({ room }: Readonly<{ room: RoomToRent }>) {
  const wide = useWideScreen()
  return (
    <section aria-label="Fotos" className="min-w-0">
      {wide ? <LargeAndOthers room={room} /> : <OneAtATime room={room} />}
    </section>
  )
}

function LargeAndOthers({ room }: Readonly<{ room: RoomToRent }>) {
  // By id: a new reading brings the same photos with other addresses
  const [order, setOrder] = useState<string[]>([])
  const place = ({ id }: RoomPhoto) => (order.includes(id) ? order.indexOf(id) : order.length)
  const photos = [...room.photos].sort((a, b) => place(a) - place(b))
  const [main, ...others] = photos
  /** They change places, so the focus stays on the button that was pressed. */
  const enlarge = (index: number) => {
    const ids = photos.map(({ id }) => id)
    ;[ids[0], ids[index + 1]] = [ids[index + 1], ids[0]]
    setOrder(ids)
  }
  return (
    <div className="space-y-3">
      <figure>
        {/* By its id: another photo never shows while the one with this name loads */}
        <PhotoImage key={main.id} src={main.large} alt={photoAlt(main, room)} whole className="aspect-[16/9] w-full rounded-xl" />
        <Caption>{main.caption}</Caption>
      </figure>
      <p aria-live="polite" className="sr-only">
        {order.length > 0 && photoAlt(main, room)}
      </p>
      {others.length > 0 && (
        <ul className="grid grid-cols-3 gap-3">
          {others.map((photo, index) => (
            <li key={index} className="min-w-0">
              <button type="button" aria-label={`Ampliar: ${photoAlt(photo, room)}`} onClick={() => enlarge(index)} className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                <PhotoImage key={photo.id} src={photo.small} alt="" className="aspect-[5/3] w-full rounded-xl" />
                <Caption>{photo.caption}</Caption>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function OneAtATime({ room }: Readonly<{ room: RoomToRent }>) {
  const { photos } = room
  const [asked, setIndex] = useState(0)
  // One may have been removed since
  const index = Math.min(asked, photos.length - 1)
  const photo = photos[index]
  // After the last comes the first: neither button is ever off
  const step = (by: number) => setIndex((index + by + photos.length) % photos.length)
  const round = buttonStyles({ variant: 'outline', size: 'icon' })
  return (
    <figure>
      <PhotoImage key={photo.id} src={photo.large} alt={photoAlt(photo, room)} whole className="aspect-[3/2] w-full rounded-xl" />
      <Caption>{photo.caption}</Caption>
      {photos.length > 1 && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <button type="button" aria-label="Foto anterior" onClick={() => step(-1)} className={round}>
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <p aria-live="polite" className="text-base text-body tabular-nums">
            Foto {index + 1} de {photos.length}
            <span className="sr-only">: {photoAlt(photo, room)}</span>
          </p>
          <button type="button" aria-label="Próxima foto" onClick={() => step(1)} className={round}>
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </figure>
  )
}

function Caption({ children }: Readonly<{ children: string | null }>) {
  return children && <span className="mt-1 block text-sm text-body [overflow-wrap:anywhere]">{children}</span>
}
