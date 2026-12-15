import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AppointmentInput } from '@favo/shared'
import { appointmentKeys } from '@/hooks/queryKeys'
import { appointmentsApi } from '@/lib/api'

export function useCreateAppointments() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AppointmentInput) => appointmentsApi.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.lists() }),
  })
}
