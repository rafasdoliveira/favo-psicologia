import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { RequestAcceptInput, RoomRequestInput } from '@favo/shared'
import { clinicKeys, rentalKeys, requestKeys, roomKeys } from '@/hooks/queryKeys'
import { roomsApi } from '@/lib/rooms-api'

function useRoomMutation<Input, Saved>(mutationFn: (input: Input) => Promise<Saved>, changes: readonly QueryKey[]) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Refused too: what is on the screen may be what is old. Not awaited, or the drawer would show the request as answered
    // before it closes
    onSettled: () => {
      for (const queryKey of changes) void queryClient.invalidateQueries({ queryKey })
    },
  })
}

/** Asks for a room. */
export const useAskForRoom = (id: string) => useRoomMutation((input: RoomRequestInput) => roomsApi.ask(id, input), [roomKeys.all])

export const useAcceptInvite = (token: string) => useRoomMutation(() => roomsApi.acceptInvite(token), [roomKeys.mines])

const ANSWERED = [requestKeys.all, rentalKeys.all, clinicKeys.renters]

/** Books the room for who asked. */
export const useAcceptRequest = (id: string) => useRoomMutation((input: RequestAcceptInput) => roomsApi.accept(id, input), ANSWERED)

export const useDeclineRequest = (id: string) => useRoomMutation(() => roomsApi.decline(id), ANSWERED)
