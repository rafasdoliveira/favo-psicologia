import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ChangeScope, RentalChangeInput, RentalInput } from '@favo/shared'
import { rentalKeys } from '@/hooks/queryKeys'
import { rentalApi } from '@/lib/rental-api'

function useRentalMutation<Input, Saved>(mutationFn: (input: Input) => Promise<Saved>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    // Refused too: what is on the screen may be what is old
    onSettled: () => queryClient.invalidateQueries({ queryKey: rentalKeys.all }),
  })
}

export const useCreateRental = () => useRentalMutation((input: RentalInput) => rentalApi.create(input))

export const useChangeRental = (id: string) => useRentalMutation((input: RentalChangeInput) => rentalApi.change(id, input))

export const useCancelRental = (id: string) => useRentalMutation((scope: ChangeScope) => rentalApi.cancel(id, scope))

/** Marks as paid today or, with false, undoes it. */
export const useRentalPayment = (id: string) => useRentalMutation((paid: boolean) => (paid ? rentalApi.pay(id) : rentalApi.undoPayment(id)))
