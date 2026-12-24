import { AUTH_MESSAGES } from '@favo/shared'
import { ApiRequestError } from '@/lib/api'

/** What a refused save shows: the message of each field and the one of the form. */
export function failureOf(error: unknown): { fields: Record<string, string>; message: string } {
  if (!(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500) {
    return { fields: {}, message: AUTH_MESSAGES.unexpected }
  }
  const hasFields = Object.keys(error.fields).length > 0
  return { fields: error.fields, message: hasFields ? AUTH_MESSAGES.invalidData : error.message }
}
