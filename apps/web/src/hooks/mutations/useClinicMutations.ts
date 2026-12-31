import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Photo, PlaceInput, PlaceResponse, RenterInput, RoomInput, RoomList } from '@favo/shared'
import { clinicKeys, rentalKeys } from '@/hooks/queryKeys'
import { clinicApi } from '@/lib/clinic-api'
import type { PickedPhoto } from '@/lib/picked-photo'

/** Sent one after the other; one that fails does not stop the others. Gives how many were not sent (SPEC-036, AC-4). */
async function sendPicked(roomId: string | null, { photos, onSending }: Pick<WithPhotos<unknown>, 'photos' | 'onSending'>) {
  let notSent = 0
  for (const [index, { file, caption, error }] of photos.entries()) {
    onSending(index + 1)
    try {
      if (error) throw new Error(error)
      await clinicApi.addPhoto(roomId, file, caption)
    } catch {
      notSent += 1
    }
  }
  return notSent
}

interface WithPhotos<Input> {
  data: Input
  /** Picked before there was where to put them. */
  photos: PickedPhoto[]
  /** The data is stored, and this one of the photos is on its way: 1 for the first. */
  onSending: (position: number) => void
}

export function useSavePlace() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ data, ...rest }: WithPhotos<PlaceInput>) => {
      const saved = await clinicApi.savePlace(data)
      return { saved, notSent: await sendPicked(null, rest) }
    },
    onSuccess: ({ saved }) => {
      queryClient.setQueryData(clinicKeys.place, saved)
      // Its photos may be of before what was just sent or renamed
      void queryClient.invalidateQueries({ queryKey: clinicKeys.place })
      // The rooms say whether there is a place
      return queryClient.invalidateQueries({ queryKey: clinicKeys.rooms })
    },
  })
}

/** Registers a room or, with an id, corrects it. */
export function useSaveRoom(id?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ data, ...rest }: WithPhotos<RoomInput>) => {
      const saved = await (id ? clinicApi.updateRoom(id, data) : clinicApi.createRoom(data))
      return { saved, notSent: await sendPicked(saved.id, rest) }
    },
    // Refused too: the list may be what is old
    onSettled: () => {
      // They show the name of the room
      void queryClient.invalidateQueries({ queryKey: rentalKeys.all })
      return queryClient.invalidateQueries({ queryKey: clinicKeys.rooms })
    },
  })
}

/** The photos of the place, with a null room, or of a room that exists: each change is stored at once (SPEC-036). */
export function usePhotoMutations(roomId: string | null) {
  const queryClient = useQueryClient()
  const listKey = roomId ? clinicKeys.rooms : clinicKeys.place
  /** Written over what is on the screen, so the photo is there as soon as the API answers. */
  const change = (photosOf: (photos: Photo[]) => Photo[]) => {
    if (roomId) {
      queryClient.setQueryData<RoomList>(clinicKeys.rooms, (list) => list && { ...list, rooms: list.rooms.map((room) => (room.id === roomId ? { ...room, photos: photosOf(room.photos) } : room)) })
    } else {
      queryClient.setQueryData<PlaceResponse>(clinicKeys.place, (data) => data && { ...data, photos: photosOf(data.photos) })
    }
  }
  // Refused: what is on the screen may be what is old
  const onError = () => void queryClient.invalidateQueries({ queryKey: listKey })
  return {
    add: useMutation({ mutationFn: (file: File) => clinicApi.addPhoto(roomId, file, ''), onSuccess: (photo) => change((photos) => [...photos.filter(({ id }) => id !== photo.id), photo]), onError }),
    rename: useMutation({
      mutationFn: ({ id, caption }: { id: string; caption: string }) => clinicApi.renamePhoto(id, caption),
      onSuccess: (saved) => change((photos) => photos.map((photo) => (photo.id === saved.id ? saved : photo))),
      onError,
    }),
    remove: useMutation({ mutationFn: (id: string) => clinicApi.removePhoto(id), onSuccess: (_, id) => change((photos) => photos.filter((photo) => photo.id !== id)), onError }),
  }
}

/** Registers a renter or, with an id, corrects the record. */
export function useSaveRenter(id?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: RenterInput) => (id ? clinicApi.updateRenter(id, input) : clinicApi.createRenter(input)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: rentalKeys.all })
      return queryClient.invalidateQueries({ queryKey: clinicKeys.renters })
    },
  })
}
