import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { PlaceInput, RenterInput, RoomInput } from '@favo/shared'
import { clinicKeys, rentalKeys } from '@/hooks/queryKeys'
import { clinicApi } from '@/lib/clinic-api'

export function useSavePlace() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: PlaceInput) => clinicApi.savePlace(input),
    onSuccess: (saved) => {
      queryClient.setQueryData(clinicKeys.place, saved)
      // The rooms say whether there is a place
      return queryClient.invalidateQueries({ queryKey: clinicKeys.rooms })
    },
  })
}

/** Registers a room or, with an id, corrects it. */
export function useSaveRoom(id?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: RoomInput) => (id ? clinicApi.updateRoom(id, input) : clinicApi.createRoom(input)),
    // Refused too: the list may be what is old
    onSettled: () => {
      // They show the name of the room
      void queryClient.invalidateQueries({ queryKey: rentalKeys.all })
      return queryClient.invalidateQueries({ queryKey: clinicKeys.rooms })
    },
  })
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
