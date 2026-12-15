import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AppointmentChanged, AppointmentChangeInput, AppointmentInput, ChangeScope } from '@favo/shared'
import { appointmentKeys } from '@/hooks/queryKeys'
import { ApiRequestError, appointmentsApi } from '@/lib/api'

export function useCreateAppointments() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AppointmentInput) => appointmentsApi.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.lists() }),
  })
}

/** The answer becomes the data of this appointment; the lists and the others of its series load again. */
function useSaveAppointment<T>(id: string, save: (value: T) => Promise<AppointmentChanged>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: ({ appointment }) => {
      queryClient.setQueryData(appointmentKeys.detail(id), appointment)
      return queryClient.invalidateQueries({ queryKey: appointmentKeys.all, predicate: (query) => query.queryKey[2] !== id })
    },
    onError: (error) => {
      // Cancelled meanwhile, in another tab or device: what is on the screen is out of date
      if (error instanceof ApiRequestError && error.status === 409 && !error.body.conflicts) {
        void queryClient.invalidateQueries({ queryKey: appointmentKeys.all })
      }
    },
  })
}

export function useChangeAppointment(id: string) {
  return useSaveAppointment(id, (input: AppointmentChangeInput) => appointmentsApi.change(id, input))
}

export function useCancelAppointment(id: string) {
  return useSaveAppointment(id, (scope: ChangeScope) => appointmentsApi.cancel(id, scope))
}
