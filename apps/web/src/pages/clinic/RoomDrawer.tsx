import { Navigate, useParams } from 'react-router-dom'
import { CLINIC_MESSAGES, parseFee, ROOM_AMENITIES, ROOM_AMENITY_LABELS, roomSchema, typedFee, validate } from '@favo/shared'
import type { Room, RoomAmenity } from '@favo/shared'
import { TextField } from '@/components/auth/TextField'
import { CheckField } from '@/components/ui/check-field'
import { Drawer } from '@/components/ui/drawer'
import { notifySuccess } from '@/components/ui/sonner'
import { useSaveRoom } from '@/hooks/mutations/useClinicMutations'
import { useRoomsQuery } from '@/hooks/queries/useClinic'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { FormShell, useSaveForm } from '@/pages/care/form-shell'
import { DrawerRecord } from './DrawerRecord'
import { Amenities, CheckGroup, PAIR } from './parts'

const ROOMS = '/clinic/rooms'

/** `/clinic/rooms/new` and `/clinic/rooms/:id/edit`, over the rooms (SPEC-033, AC-8 to AC-14). */
export function RoomDrawer() {
  const { id } = useParams()
  const { leaveTo, close } = useDrawerExit(ROOMS)
  const rooms = useRoomsQuery()
  const onSaved = () => leaveTo(ROOMS)
  if (rooms.data?.hasPlace === false) return <Navigate to="/clinic/place" replace />
  return (
    <Drawer title={id ? 'Editar sala' : 'Nova sala'} onClose={close}>
      {id ? (
        <DrawerRecord query={rooms} record={rooms.data?.rooms.find((room) => room.id === id)} notFound={CLINIC_MESSAGES.roomNotFound}>
          {(room) => <RoomForm room={room} onSaved={onSaved} />}
        </DrawerRecord>
      ) : (
        <RoomForm onSaved={onSaved} />
      )}
    </Drawer>
  )
}

function startOf(room?: Room) {
  return {
    name: room?.name ?? '',
    seats: room ? String(room.seats) : '',
    hourlyPrice: typedFee(room?.hourlyPrice ?? null),
    shiftPrice: typedFee(room?.shiftPrice ?? null),
    amenities: room?.amenities ?? ([] as RoomAmenity[]),
    listed: room?.listed ?? true,
    outOfUse: room?.outOfUse ?? false,
  }
}

function RoomForm({ room, onSaved }: Readonly<{ room?: Room; onSaved: () => void }>) {
  const { form, change, fields, shell } = useSaveForm({
    initial: () => startOf(room),
    check: ({ seats, hourlyPrice, shiftPrice, ...rest }) =>
      validate(roomSchema, { ...rest, seats: seats.trim() ? Number(seats) : null, hourlyPrice: parseFee(hourlyPrice), shiftPrice: parseFee(shiftPrice) }),
    mutation: useSaveRoom(room?.id),
    onSaved: () => {
      notifySuccess(room ? CLINIC_MESSAGES.roomUpdated : CLINIC_MESSAGES.roomCreated)
      onSaved()
    },
  })
  return (
    <FormShell submitLabel="Salvar" {...shell}>
      <div className={PAIR}>
        <TextField label="Nome" value={form.name} onChange={(event) => change({ name: event.target.value })} error={fields.name} autoComplete="off" />
        <TextField label="Pessoas" inputMode="numeric" value={form.seats} onChange={(event) => change({ seats: event.target.value })} error={fields.seats} autoComplete="off" />
      </div>
      <div className={PAIR}>
        <TextField
          label="Valor por hora"
          inputMode="decimal"
          value={form.hourlyPrice}
          onChange={(event) => change({ hourlyPrice: event.target.value })}
          error={fields.hourlyPrice}
          hint="Informe um dos dois valores, ou os dois."
          autoComplete="off"
        />
        <TextField
          label="Valor por turno"
          inputMode="decimal"
          value={form.shiftPrice}
          onChange={(event) => change({ shiftPrice: event.target.value })}
          error={fields.shiftPrice}
          autoComplete="off"
        />
      </div>
      <Amenities title="A sala tem" values={ROOM_AMENITIES} labels={ROOM_AMENITY_LABELS} chosen={form.amenities} onChange={(amenities) => change({ amenities })} />
      <CheckGroup title="Busca">
        <CheckField label="Mostrar esta sala para quem procura" checked={form.listed} onChange={(listed) => change({ listed })} />
        {room && <CheckField label="Fora de uso" checked={form.outOfUse} onChange={(outOfUse) => change({ outOfUse })} />}
      </CheckGroup>
    </FormShell>
  )
}
