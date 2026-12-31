import { Link, useSearchParams } from 'react-router-dom'
import { addressText, elsewhereText, foundText, freeDayText, notFoundText, photoAlt, pricesText, ROOM_MESSAGES, roomName, samePlace, SHIFT_NAMES, SHIFTS, WEEKDAYS } from '@favo/shared'
import type { FoundRoom, RoomCity, RoomPhoto, RoomSearch } from '@favo/shared'
import { LoadFailure } from '@/components/LoadFailure'
import { Paged } from '@/components/Paged'
import { PhotoImage } from '@/components/PhotoImage'
import { Combobox } from '@/components/ui/combobox'
import { Button } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { useRoomPlacesQuery, useRoomSearchQuery } from '@/hooks/queries/useRooms'
import { useFilters } from '@/hooks/useFilters'
import { useListPosition } from '@/hooks/useListPosition'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { cityOf, readSearch, roomPath } from './search'

const ANY = ''
const DAYS = [{ value: ANY, label: 'Qualquer' }, ...WEEKDAYS.map(({ weekday, label }) => ({ value: String(weekday), label }))]
const SHIFT_OPTIONS = [{ value: ANY, label: 'Qualquer' }, ...SHIFTS.map((shift) => ({ value: shift, label: SHIFT_NAMES[shift] }))]
const cityLabel = ({ city, state }: Pick<RoomCity, 'city' | 'state'>) => `${city}, ${state}`

/** `/rooms`: the rooms of others with a free shift (SPEC-035, AC-1 to AC-9). */
export function RoomSearchPage() {
  const places = useRoomPlacesQuery()
  if (!places.data) return places.isError ? <LoadFailure onRetry={() => void places.refetch()} /> : <p className="text-sm text-muted">Carregando...</p>
  if (places.data.cities.length === 0) return <p className="text-base text-muted">{ROOM_MESSAGES.none}</p>
  return <Search cities={places.data.cities} />
}

function Search({ cities }: Readonly<{ cities: RoomCity[] }>) {
  const [params] = useSearchParams()
  const filter = useFilters()
  const asked = readSearch(params)
  const city = cityOf(asked, cities)
  const listed = cities.find((one) => city && samePlace(one.city, city.city) && one.state === city.state)
  const { neighbourhood, weekday, shift } = asked
  const chosen = listed?.neighbourhoods.find((one) => neighbourhood && samePlace(one, neighbourhood)) ?? neighbourhood ?? ANY
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <ChoiceField label="Cidade">
            {(props) => (
              <Combobox
                {...props}
                value={(listed ?? city) ? cityLabel(listed ?? (city as RoomCity)) : ANY}
                chosenLabel={city ? cityLabel(city) : undefined}
                options={cities.map((one) => ({ value: cityLabel(one), label: cityLabel(one) }))}
                searchLabel="Buscar cidade"
                listLabel="Cidades"
                empty="Nenhuma cidade encontrada."
                onChange={(label) => {
                  const next = cities.find((one) => cityLabel(one) === label)
                  if (next) filter({ city: next.city, state: next.state, neighbourhood: null })
                }}
              />
            )}
          </ChoiceField>
        </div>
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <ChoiceField label="Bairro">
            {(props) => (
              <Combobox
                {...props}
                value={chosen}
                chosenLabel={chosen || undefined}
                options={[{ value: ANY, label: 'Todos' }, ...(listed?.neighbourhoods ?? []).map((name) => ({ value: name, label: name }))]}
                searchLabel="Buscar bairro"
                listLabel="Bairros"
                empty="Nenhum bairro encontrado."
                onChange={(name) => filter({ neighbourhood: name || null })}
              />
            )}
          </ChoiceField>
        </div>
        <div className="min-w-0">
          <ChoiceField label="Dia">{(props) => <Select {...props} value={String(weekday ?? ANY)} options={DAYS} onChange={(day) => filter({ weekday: day || null })} />}</ChoiceField>
        </div>
        <div className="min-w-0">
          <ChoiceField label="Turno">{(props) => <Select {...props} value={shift ?? ANY} options={SHIFT_OPTIONS} onChange={(one) => filter({ shift: one || null })} />}</ChoiceField>
        </div>
      </div>
      {city ? <Results city={city} neighbourhood={chosen || null} /> : <p className="text-base text-muted">{ROOM_MESSAGES.city}</p>}
    </div>
  )
}

function Results({ city, neighbourhood }: Readonly<{ city: Pick<RoomCity, 'city' | 'state'>; neighbourhood: string | null }>) {
  const [params] = useSearchParams()
  const { weekday, shift } = readSearch(params)
  const { position, openPage, openSize } = useListPosition()
  const query = useRoomSearchQuery({ city: city.city, state: city.state, neighbourhood, weekday, shift, ...position })
  const { data } = query
  const where = neighbourhood ?? city.city
  // The room keeps what was looked for, to go back to it and to fill in the request
  const searched = new URLSearchParams(params)
  searched.set('city', city.city)
  searched.set('state', city.state)
  return (
    <section aria-label="Salas encontradas" className="space-y-4">
      <div aria-live="polite" aria-atomic="true">
        {query.isPending && <p className="text-sm text-muted">Carregando...</p>}
        {data && (
          <h2 className="text-lg font-bold text-ink [overflow-wrap:anywhere] lg:text-xl">{data.total > 0 ? foundText(data.total, where) : notFoundText(where, { weekday, shift })}</h2>
        )}
      </div>
      {query.isError && <LoadFailure onRetry={() => void query.refetch()} />}
      {data?.total === 0 && <Elsewhere elsewhere={data.elsewhere} />}
      {data && data.total > 0 && (
        <Paged list={data} position={position} loading={query.isPlaceholderData} onPage={openPage} onSize={openSize}>
          <ul className="grid gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
            {data.rooms.map((room) => (
              <li key={room.id} className="min-w-0">
                <RoomCard room={room} search={searched.toString()} />
              </li>
            ))}
          </ul>
        </Paged>
      )}
    </section>
  )
}

function RoomCard({ room, search }: Readonly<{ room: FoundRoom; search: string }>) {
  const [photo] = room.photos as [RoomPhoto?]
  return (
    <article className="group relative flex h-full flex-col items-start gap-1 rounded-xl text-base text-body [overflow-wrap:anywhere] focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-4">
      <PhotoImage src={photo?.small} alt={photo ? photoAlt(photo, room) : ''} className="mb-2 aspect-[5/3] w-full rounded-xl" />
      <h3 className="font-bold text-ink">
        <Link to={`${roomPath(room.id)}?${search}`} className="after:absolute after:inset-0 focus:outline-none group-hover:underline">
          {roomName(room)}
        </Link>
      </h3>
      <p>{addressText(room)}</p>
      <p className="tabular-nums">{pricesText(room)}</p>
      {/* One tone for what is free and another for what is not: the text says which */}
      <p className={room.free ? 'mt-1 rounded-md bg-scheduled px-2 py-0.5 text-sm font-medium text-ink' : 'mt-1 rounded-md bg-subtle px-2 py-0.5 text-sm font-medium text-muted'}>
        {room.free ? `Livre ${freeDayText(room.free)}` : ROOM_MESSAGES.noFreeShift}
      </p>
    </article>
  )
}

/** The way out of a search that found nothing (AC-7). */
function Elsewhere({ elsewhere }: Readonly<{ elsewhere: RoomSearch['elsewhere'] }>) {
  const [params] = useSearchParams()
  const filter = useFilters()
  if (!elsewhere) return <p className="text-base text-muted">{ROOM_MESSAGES.tryAnother}</p>
  const { neighbourhood } = elsewhere
  return (
    <div className="space-y-4">
      <p className="text-base text-body [overflow-wrap:anywhere]">{elsewhereText(elsewhere, readSearch(params))}</p>
      <Button
        variant="soft"
        className="max-w-full"
        onClick={(event) => {
          // The button leaves with the search it was about
          const title = event.currentTarget.closest('main')?.querySelector<HTMLElement>('h1')
          if (title) title.tabIndex = -1
          title?.focus({ preventScroll: true })
          filter({ neighbourhood })
        }}
      >
        <span className="truncate">Ver salas em {neighbourhood}</span>
      </Button>
    </div>
  )
}
