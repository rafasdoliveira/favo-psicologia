import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AccountUpdate, PasswordChange } from '@favo/shared'
import { useAuth } from '@/contexts/AuthContext'
import { anamnesisKeys, myAccountKeys } from '@/hooks/queryKeys'
import { myAccountApi } from '@/lib/api'

export function useUpdateMyAccount() {
  const queryClient = useQueryClient()
  const { rename } = useAuth()
  return useMutation({
    mutationFn: (input: AccountUpdate) => myAccountApi.update(input),
    onSuccess: async (account) => {
      // A read already on its way would bring the old names back
      await queryClient.cancelQueries({ queryKey: myAccountKeys.all })
      queryClient.setQueryData(myAccountKeys.all, account)
      rename(account)
      // The anamnesis shows the name of who filled it in
      return queryClient.invalidateQueries({ queryKey: anamnesisKeys.all })
    },
    // Refused: the account may have been renamed by its owner meanwhile (AC-9)
    onError: () => queryClient.invalidateQueries({ queryKey: myAccountKeys.all }),
  })
}

export function useChangePassword() {
  return useMutation({ mutationFn: (input: PasswordChange) => myAccountApi.changePassword(input) })
}
