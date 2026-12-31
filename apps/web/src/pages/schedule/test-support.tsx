import { AUTH_MESSAGES } from '@favo/shared'
import type { Appointment } from '@favo/shared'
import { fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { ApiRequestError, appointmentsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { AppointmentPage } from './AppointmentPage'

export const OFFLINE = new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })

/** The failures that keep what was typed, for `it.each`. */
export const FAILURES = [
  ['a network failure', OFFLINE],
  ['a 500', new ApiRequestError(500, 'Internal', { message: 'Internal' })],
] as const

/** Opens `/schedule/a1` with this appointment. */
export async function openAppointment(data: Appointment) {
  vi.spyOn(appointmentsApi, 'get').mockResolvedValue(data)
  const view = renderAt('/schedule/a1', '/schedule/:id', <main><AppointmentPage /></main>)
  await screen.findByRole('heading', { name: data.patientName })
  return view
}

export type User = Awaited<ReturnType<typeof openAppointment>>['user']

export function click(user: User, name: string) {
  return user.click(screen.getByRole('button', { name }))
}

export function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
