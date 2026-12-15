import { APPOINTMENT_MESSAGES } from '@favo/shared'
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, appointmentsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { appointment } from './fixtures'
import { AppointmentPage } from './AppointmentPage'

function renderAppointment(id = 'a1') {
  return renderAt(`/schedule/${id}`, '/schedule/:id', <AppointmentPage />)
}

describe('AppointmentPage', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-20 · shows the appointment with its notes', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockResolvedValue({ ...appointment('2026-12-16T17:00:00.000Z'), notes: 'Primeira sessão' })

    // Act
    renderAppointment()

    // Assert
    expect(await screen.findByRole('heading', { name: 'Maria Oliveira' })).toBeInTheDocument()
    expect(screen.getByText('16/12/2026, 14:00–14:50')).toBeInTheDocument()
    expect(screen.getByText('Primeira sessão')).toBeInTheDocument()
  })

  it('AC-20 · says the appointment was not found, with the way back', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'get').mockRejectedValue(
      new ApiRequestError(404, APPOINTMENT_MESSAGES.notFound, { message: APPOINTMENT_MESSAGES.notFound }),
    )

    // Act
    renderAppointment('outro')

    // Assert
    expect(await screen.findByText(APPOINTMENT_MESSAGES.notFound)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar para a agenda' })).toHaveAttribute('href', '/schedule')
  })
})
