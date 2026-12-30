import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Patient, PatientInput } from '@favo/shared'
import { patientKeys, receiptKeys } from '@/hooks/queryKeys'
import { patientsApi } from '@/lib/api'

function useInvalidatePatients() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: patientKeys.all })
}

export function useCreatePatient() {
  const invalidate = useInvalidatePatients()
  return useMutation({ mutationFn: (input: PatientInput) => patientsApi.create(input), onSuccess: invalidate })
}

/** The answer is the patient as saved: it becomes the record's data, and the lists and pickers load again. */
function useSavePatient<T>(id: string, save: (value: T) => Promise<Patient>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: save,
    onSuccess: (patient) => {
      queryClient.setQueryData(patientKeys.detail(id), patient)
      // Who pays and the CPFs of the receipts come from the registration (SPEC-029)
      return Promise.all([patientKeys.lists(), patientKeys.options(), receiptKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
    },
  })
}

export function useUpdatePatient(id: string) {
  return useSavePatient(id, (input: PatientInput) => patientsApi.update(id, input))
}

export function useSetPatientActive(id: string) {
  return useSavePatient(id, (active: boolean) => patientsApi.setActive(id, active))
}
