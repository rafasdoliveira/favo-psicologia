import { AUTH_MESSAGES } from '@favo/shared'
import type {
  ApiError,
  FiscalData,
  FiscalDataUpdate,
  ReceiptFile,
  ReceiptFileConfirmed,
  ReceiptFileData,
  ReceiptFilePreview,
  ReceiptList,
  ReceiptPayerInput,
  ReceiptPayerOptions,
  ReceiptPeriod,
  ReceiptSituation,
} from '@favo/shared'
import { ApiRequestError, authorizedFetch, authorizedJson, searchOf } from './api'

export interface ReceiptListFilters extends ReceiptPeriod {
  situation?: ReceiptSituation
  page: number
  size: number
}

const payerUrl = (appointmentId: string) => `/api/receipts/${encodeURIComponent(appointmentId)}/payer`
const fileUrl = (id: string) => `/api/receipts/files/${encodeURIComponent(id)}`

/** The receipts for Receita Saúde (SPEC-029). */
export const receiptsApi = {
  list: (filters: ReceiptListFilters) => authorizedJson<ReceiptList>(`/api/receipts${searchOf(filters)}`, 'GET'),
  payer: (appointmentId: string) => authorizedJson<ReceiptPayerOptions>(payerUrl(appointmentId), 'GET'),
  choosePayer: (appointmentId: string, input: ReceiptPayerInput) => authorizedJson<ReceiptPayerOptions>(payerUrl(appointmentId), 'PUT', input),
  preview: (period: ReceiptPeriod) => authorizedJson<ReceiptFilePreview>(`/api/receipts/files/preview${searchOf(period)}`, 'GET'),
  prepare: (input: ReceiptFileData) => authorizedJson<ReceiptFile>('/api/receipts/files', 'POST', input),
  file: (id: string) => authorizedJson<ReceiptFile>(fileUrl(id), 'GET'),
  confirm: (id: string) => authorizedJson<ReceiptFileConfirmed>(`${fileUrl(id)}/confirmation`, 'POST'),
  /** As bytes: read as text, the accents of its encoding would be lost. */
  content: async (id: string) => {
    const response = await authorizedFetch(`${fileUrl(id)}/content`).catch(() => null)
    if (response?.ok) return response.blob()
    const body = (await response?.json().catch(() => null)) as ApiError | null | undefined
    const message = body?.message ?? AUTH_MESSAGES.unexpected
    throw new ApiRequestError(response?.status ?? 0, message, { message })
  },
}

export const fiscalDataApi = {
  get: () => authorizedJson<FiscalData>('/api/account/fiscal-data', 'GET'),
  save: (input: FiscalDataUpdate) => authorizedJson<FiscalData>('/api/account/fiscal-data', 'PUT', input),
}
