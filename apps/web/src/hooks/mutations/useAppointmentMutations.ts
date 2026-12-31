import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Appointment, AppointmentChanged, AppointmentChangeInput, AppointmentInput, ChangeScope, FeeChangeData, MissedData } from '@favo/shared'
import { appointmentKeys, patientKeys } from '@/hooks/queryKeys'
import { ApiRequestError, appointmentsApi } from '@/lib/api'

export function useCreateAppointments() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AppointmentInput) => appointmentsApi.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: patientKeys.details() })
      return queryClient.invalidateQueries({ queryKey: appointmentKeys.all })
    },
  })
}

/** The answer becomes the data of this appointment; the lists and the others of its series load again. */
function useSaveAppointment<T>(id: string, save: (value: T) => Promise<AppointmentChanged>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: ({ appointment }) => {
      queryClient.setQueryData(appointmentKeys.detail(id), appointment)
      // The page of the patient has the first and the next sessions (SPEC-022, AC-30)
      void queryClient.invalidateQueries({ queryKey: patientKeys.details() })
      return queryClient.invalidateQueries({ queryKey: appointmentKeys.all, predicate: (query) => query.queryKey[2] !== id })
    },
    onError: (error) => {
      // Changed, cancelled or paid meanwhile, in another tab or device: what is on the screen is out of date
      if (error instanceof ApiRequestError && error.status === 409 && !error.body.conflicts) {
        void queryClient.invalidateQueries({ queryKey: appointmentKeys.all })
        void queryClient.invalidateQueries({ queryKey: patientKeys.details() })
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

export function useChangeFee(id: string) {
  return useSaveAppointment(id, (input: FeeChangeData) => appointmentsApi.changeFee(id, input))
}

const onlyThis = (appointment: Appointment): AppointmentChanged => ({ appointment, changed: 1 })

export function usePay(id: string) {
  return useSaveAppointment(id, async (paidOn: string) => onlyThis(await appointmentsApi.pay(id, paidOn)))
}

export function useUndoPayment(id: string) {
  return useSaveAppointment<void>(id, async () => onlyThis(await appointmentsApi.undoPayment(id)))
}

/** The patient missed the session (SPEC-025). */
export function useMiss(id: string) {
  return useSaveAppointment(id, async (input: MissedData) => onlyThis(await appointmentsApi.miss(id, input)))
}

export function useUndoMiss(id: string) {
  return useSaveAppointment<void>(id, async () => onlyThis(await appointmentsApi.undoMiss(id)))
}
