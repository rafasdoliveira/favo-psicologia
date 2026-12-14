import { useMutation } from '@tanstack/react-query'
import { authApi } from '@/lib/api'

export function useResendConfirmation() {
  return useMutation({ mutationFn: (input: string) => authApi.resendConfirmation(input) })
}
