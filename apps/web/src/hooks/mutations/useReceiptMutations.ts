import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { FiscalDataUpdate, ReceiptFile, ReceiptFileData, ReceiptPayerInput } from '@favo/shared'
import { appointmentKeys, fiscalDataKeys, patientKeys, receiptKeys } from '@/hooks/queryKeys'
import { saveFile } from '@/lib/save-file'
import { fiscalDataApi, receiptsApi } from '@/lib/receipts-api'

export function useSaveFiscalData() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: FiscalDataUpdate) => fiscalDataApi.save(input),
    onSuccess: (data) => queryClient.setQueryData(fiscalDataKeys.all, data),
  })
}

/** The CPF of the patient goes to the registration, so the patients load again too. */
export function useChoosePayer(appointmentId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReceiptPayerInput) => receiptsApi.choosePayer(appointmentId, input),
    onSuccess: () => Promise.all([receiptKeys.all, patientKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  })
}

export function usePrepareReceipts() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ReceiptFileData) => receiptsApi.prepare(input),
    onSuccess: (file) => {
      queryClient.setQueryData(receiptKeys.file(file.id), file)
      return queryClient.invalidateQueries({ queryKey: [...receiptKeys.all, 'list'] })
    },
  })
}

export function useDownloadReceipts() {
  return useMutation({ mutationFn: async (file: ReceiptFile) => saveFile(await receiptsApi.content(file.id), file.fileName) })
}

/** The appointments tell if their receipt was issued. */
export function useConfirmReceipts(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => receiptsApi.confirm(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.all }),
  })
}
