import { useMutation } from '@tanstack/react-query'
import { authApi } from '@/lib/api'

export function useConfirmEmail() {
  return useMutation({ mutationFn: (input: string) => authApi.confirmEmail(input) })
}
