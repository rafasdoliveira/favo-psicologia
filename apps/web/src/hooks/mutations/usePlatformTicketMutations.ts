import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { PlatformTicket, TicketCloseInput } from '@favo/shared'
import { platformTicketKeys } from '@/hooks/queryKeys'
import { platformTicketsApi } from '@/lib/api'
import type { TicketMessage } from './useSupportTicketMutations'

function useChangeTicket<Input>(change: (input: Input) => Promise<PlatformTicket>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: change,
    // The mutation does not keep the text after the screen closes
    gcTime: 0,
    // The ticket changes of list: the admin may already be there when the answer arrives
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: platformTicketKeys.lists() }),
  })
}

export function useAnswerTicket(id: string) {
  return useChangeTicket(({ message, lastMessageId }: TicketMessage) => platformTicketsApi.answer(id, { message, lastMessageId }))
}

export function useCloseTicket(id: string) {
  return useChangeTicket((input: TicketCloseInput) => platformTicketsApi.close(id, input))
}
