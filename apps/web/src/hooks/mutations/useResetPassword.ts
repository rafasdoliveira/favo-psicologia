import { useMutation } from '@tanstack/react-query'
import type { ResetPasswordInput } from '@favo/shared'
import { authApi } from '@/lib/api'

export function useResetPassword() {
  return useMutation({ mutationFn: (input: ResetPasswordInput) => authApi.resetPassword(input) })
}
