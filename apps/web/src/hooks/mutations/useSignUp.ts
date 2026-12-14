import type { SignUpInput } from '@favo/shared'
import { useMutation } from '@tanstack/react-query'
import { authApi } from '@/lib/api'

export function useSignUp() {
  return useMutation({ mutationFn: (input: SignUpInput) => authApi.signUp(input) })
}
