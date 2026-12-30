import { useQuery } from '@tanstack/react-query'
import type { ReceiptPeriod } from '@favo/shared'
import { fiscalDataKeys, receiptKeys } from '@/hooks/queryKeys'
import { fiscalDataApi, receiptsApi, type ReceiptListFilters } from '@/lib/receipts-api'
import { keepWhilePaging } from './keepWhilePaging'

export function useReceiptsQuery(filters: ReceiptListFilters) {
  return useQuery({ queryKey: receiptKeys.list(filters), queryFn: () => receiptsApi.list(filters), placeholderData: keepWhilePaging(filters) })
}

/** The CPFs are read again each time the window opens. */
export function useReceiptPayerQuery(appointmentId: string) {
  return useQuery({ queryKey: receiptKeys.payer(appointmentId), queryFn: () => receiptsApi.payer(appointmentId), gcTime: 0 })
}

/** What goes in a file is counted again each time the window opens. */
export function useReceiptPreviewQuery(period: ReceiptPeriod) {
  return useQuery({ queryKey: receiptKeys.preview(period), queryFn: () => receiptsApi.preview(period), gcTime: 0 })
}

export function useReceiptFileQuery(id: string) {
  return useQuery({ queryKey: receiptKeys.file(id), queryFn: () => receiptsApi.file(id) })
}

export function useFiscalDataQuery() {
  return useQuery({ queryKey: fiscalDataKeys.all, queryFn: () => fiscalDataApi.get() })
}
