import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { SupportReplyInput, SupportTicket, SupportTicketInput } from '@favo/shared'
import { supportKeys } from '@/hooks/queryKeys'
import { supportTicketsApi } from '@/lib/api'

function useSendToSupport<Input>(send: (input: Input) => Promise<SupportTicket>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    // The mutation does not keep the text after the screen closes
    gcTime: 0,
    // She may already be back in the list when the answer arrives
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: supportKeys.lists() }),
  })
}

export function useOpenTicket() {
  return useSendToSupport((input: SupportTicketInput) => supportTicketsApi.open(input))
}

export function useReplyToTicket(id: string) {
  return useSendToSupport((input: SupportReplyInput) => supportTicketsApi.reply(id, input))
}
