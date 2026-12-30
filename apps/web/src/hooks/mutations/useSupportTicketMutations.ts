import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { SupportTicket, SupportTicketInput, TicketCloseInput } from '@favo/shared'
import { supportKeys } from '@/hooks/queryKeys'
import { supportTicketsApi } from '@/lib/api'

/** What is written in a ticket, for each side to send as its route wants it. */
export interface TicketMessage {
  /** The same in every try, until it is sent (SPEC-024, AC-13). */
  id: string
  message: string
  lastMessageId: string
}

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
  return useSendToSupport(({ id: messageId, message }: TicketMessage) => supportTicketsApi.reply(id, { id: messageId, message }))
}

export function useCloseMyTicket(id: string) {
  return useSendToSupport((input: TicketCloseInput) => supportTicketsApi.close(id, input))
}
