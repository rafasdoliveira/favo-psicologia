import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AccountUpdate, FeaturesUpdate, MyAccount, PasswordChange } from '@favo/shared'
import { useAuth } from '@/contexts/AuthContext'
import { anamnesisKeys, myAccountKeys } from '@/hooks/queryKeys'
import { myAccountApi } from '@/lib/api'

function useChangeMyAccount<Input>(change: (input: Input) => Promise<MyAccount>) {
  const queryClient = useQueryClient()
  const { updateUser } = useAuth()
  return useMutation({
    mutationFn: change,
    onSuccess: async (account) => {
      // A read already on its way would bring the old names back
      await queryClient.cancelQueries({ queryKey: myAccountKeys.all })
      queryClient.setQueryData(myAccountKeys.all, account)
      updateUser(account)
      // The anamnesis shows the name of who filled it in
      return queryClient.invalidateQueries({ queryKey: anamnesisKeys.all })
    },
    // Refused: the account may have been renamed by its owner meanwhile (AC-9)
    onError: () => queryClient.invalidateQueries({ queryKey: myAccountKeys.all }),
  })
}

export function useUpdateMyAccount() {
  return useChangeMyAccount((input: AccountUpdate) => myAccountApi.update(input))
}

/** What the account does (SPEC-032). */
export function useSetFeatures() {
  const queryClient = useQueryClient()
  return useChangeMyAccount(async (input: FeaturesUpdate) => {
    const account = await myAccountApi.setFeatures(input)
    // Nothing of the patients stays in the browser of who does not see them any more (AC-10 and AC-14)
    if (!account.features.seesPatients) queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== myAccountKeys.all[0] })
    return account
  })
}

export function useChangePassword() {
  return useMutation({ mutationFn: (input: PasswordChange) => myAccountApi.changePassword(input) })
}
