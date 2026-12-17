import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AccountList } from '@favo/shared'
import { platformAccountKeys } from '@/hooks/queryKeys'
import { platformAccountsApi } from '@/lib/api'

/** Deactivates or reactivates an account; the lists on the screen show it as the API answered. */
export function useSetAccountActive() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => platformAccountsApi.setActive(id, active),
    onSuccess: (changed) => {
      queryClient.setQueriesData<AccountList>({ queryKey: platformAccountKeys.lists() }, (list) =>
        list && { ...list, accounts: list.accounts.map((account) => (account.id === changed.id ? changed : account)) },
      )
      // A list on its way could bring the state of before the change: it is asked for again
      void queryClient.invalidateQueries({ queryKey: platformAccountKeys.lists() })
    },
  })
}
