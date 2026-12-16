import { APPOINTMENT_MESSAGES } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appointmentsApi, patientsApi } from '@/lib/api'
import { renderAt } from '@/test/render'
import { appointment, PATIENTS, PEDRO_ID } from './fixtures'
import { OFFLINE } from './test-support'
import { SchedulePage } from './SchedulePage'

function renderSchedule(entry: Parameters<typeof renderAt>[0] = '/schedule') {
  return renderAt(entry, '/schedule', <SchedulePage />)
}

describe('SchedulePage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('AC-12 · shows the current week, Monday to Sunday, with each appointment sorted by the start', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({
      appointments: [
        appointment('2026-12-16T17:00:00.000Z'),
        appointment('2026-12-17T12:00:00.000Z', { type: 'parent_guidance', patientName: 'Pedro Reis' }),
      ],
    })

    // Act
    renderSchedule()

    // Assert
    const thursday = await screen.findByRole('region', { name: /quinta-feira, 17\/12/i })
    expect(within(thursday).getByRole('link')).toHaveTextContent('09:00–09:50 · Pedro Reis · Orientação parental')
    const wednesday = screen.getByRole('region', { name: /quarta-feira, 16\/12/i })
    expect(within(wednesday).getByRole('link')).toHaveTextContent('14:00–14:50 · Maria Oliveira · Atendimento')
    expect(screen.getAllByRole('region').map((day) => day.getAttribute('aria-label'))).toHaveLength(7)
    expect(list).toHaveBeenCalledWith({ from: '2026-12-14', to: '2026-12-20', patientId: null })
  })

  it('#64 · without a connection, a week already read stays on the screen', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
    const { user } = renderSchedule()
    await screen.findByRole('link', { name: /Maria Oliveira/ })
    await user.click(screen.getByRole('button', { name: 'Próxima' }))
    await screen.findByRole('region', { name: /quarta-feira, 23\/12/i })
    list.mockRejectedValue(OFFLINE)
    onlineManager.setOnline(false)

    // Act
    await user.click(screen.getByRole('button', { name: 'Anterior' }))

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
  })

  it('#64 · the patients of the filter that did not load do not show as "Todos os pacientes"', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.mocked(patientsApi.list).mockRejectedValue(OFFLINE)

    // Act
    renderSchedule(`/schedule?patientId=${PEDRO_ID}`)

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByLabelText('Filtrar por paciente')).toHaveDisplayValue('Paciente selecionado')
  })

  it('AC-12 · "Próxima" shows the next week', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule()
    await screen.findByText(APPOINTMENT_MESSAGES.emptyWeek)

    // Act
    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-21', to: '2026-12-27', patientId: null }))
  })

  it('AC-12 · "Anterior" shows the week before', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule()
    await screen.findByText(APPOINTMENT_MESSAGES.emptyWeek)

    // Act
    await user.click(screen.getByRole('button', { name: 'Anterior' }))

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-07', to: '2026-12-13', patientId: null }))
  })

  it('AC-12 · "Hoje" goes back to the current week', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule('/schedule?date=2027-03-10')
    await screen.findByText(APPOINTMENT_MESSAGES.emptyWeek)

    // Act
    await user.click(screen.getByRole('button', { name: 'Hoje' }))

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-14', to: '2026-12-20', patientId: null }))
  })

  it('AC-13 · "Dia" shows only the chosen day and keeps the view in the URL', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule()
    await screen.findByText(APPOINTMENT_MESSAGES.emptyWeek)

    // Act
    await user.click(screen.getByRole('button', { name: 'Dia' }))

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-16', to: '2026-12-16', patientId: null }))
    expect(screen.getByTestId('path')).toHaveTextContent('/schedule?view=day&date=2026-12-16')
  })

  it('AC-13 · a URL with the day view opens that day', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })

    // Act
    renderSchedule('/schedule?view=day&date=2026-12-18')

    // Assert
    expect(await screen.findByText(APPOINTMENT_MESSAGES.emptyDay)).toBeInTheDocument()
    expect(list).toHaveBeenCalledWith({ from: '2026-12-18', to: '2026-12-18', patientId: null })
  })

  it('AC-14 · "Filtrar por paciente" asks only for the appointments of that patient', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule()
    await screen.findByRole('option', { name: 'Pedro Reis' })

    // Act
    await user.selectOptions(screen.getByLabelText('Filtrar por paciente'), 'Pedro Reis')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-14', to: '2026-12-20', patientId: PEDRO_ID }))
  })

  it('AC-14 · "Todos os pacientes" removes the filter', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule(`/schedule?patientId=${PEDRO_ID}`)
    await screen.findByRole('option', { name: 'Pedro Reis' })

    // Act
    await user.selectOptions(screen.getByLabelText('Filtrar por paciente'), 'Todos os pacientes')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-14', to: '2026-12-20', patientId: null }))
  })

  it('AC-15 · an empty week offers to schedule on the date shown', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })

    // Act
    renderSchedule()

    // Assert
    expect(await screen.findByText(APPOINTMENT_MESSAGES.emptyWeek)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Agendar atendimento' })).toHaveAttribute('href', '/schedule/new?date=2026-12-16')
  })

  it('AC-15 · an empty day offers to schedule on that day', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })

    // Act
    renderSchedule('/schedule?view=day&date=2026-12-18')

    // Assert
    expect(await screen.findByText(APPOINTMENT_MESSAGES.emptyDay)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Agendar atendimento' })).toHaveAttribute('href', '/schedule/new?date=2026-12-18')
  })

  it('AC-16 · shows the times in Brasília even in a device in Lisbon', async () => {
    // Arrange
    vi.stubEnv('TZ', 'Europe/Lisbon')
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [appointment('2026-12-16T23:30:00.000Z')] })

    // Act
    renderSchedule()

    // Assert
    const wednesday = await screen.findByRole('region', { name: /quarta-feira, 16\/12/i })
    expect(await within(wednesday).findByRole('link')).toHaveTextContent('20:30–21:20 · Maria Oliveira')
  })

  it('AC-3 · shows the message left by the scheduling', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })

    // Act
    renderSchedule({ pathname: '/schedule', search: '?view=day&date=2026-12-16', state: { notice: APPOINTMENT_MESSAGES.created(10) } })

    // Assert
    expect(await screen.findByText('10 atendimentos agendados.')).toBeInTheDocument()
  })

  it('SPEC-006 AC-5 · keeps a cancelled appointment in the schedule, struck through and labeled "Cancelado"', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({
      appointments: [appointment('2026-12-16T17:00:00.000Z', { status: 'cancelled', paymentStatus: 'cancelled' }), appointment('2026-12-17T17:00:00.000Z')],
    })

    // Act
    renderSchedule()

    // Assert
    const [cancelled, kept] = await screen.findAllByRole('link', { name: /Maria Oliveira/ })
    expect(cancelled).toHaveTextContent(/14:00–14:50 · Maria Oliveira · Atendimento\s*Cancelado/)
    expect(cancelled).toHaveClass('line-through')
    expect(kept).not.toHaveTextContent('Cancelado')
    expect(kept).not.toHaveClass('line-through')
  })

  it('SPEC-007 AC-15 · labels the payment of the appointments with a fee above zero', async () => {
    // Arrange
    const at = (hour: number, overrides: object) => appointment(`2026-12-16T${hour}:00:00.000Z`, overrides)
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({
      appointments: [
        at(12, { fee: '180.00', paymentStatus: 'paid', paidOn: '2026-12-14' }),
        at(13, { fee: '180.00' }),
        at(14, { fee: '180.00', status: 'cancelled', paymentStatus: 'cancelled' }),
        at(15, { fee: '0.00' }),
        at(16, { fee: null }),
      ],
    })

    // Act
    renderSchedule()

    // Assert
    const links = await screen.findAllByRole('link', { name: /Maria Oliveira/ })
    expect(links.map((link) => link.textContent?.split(' · Atendimento')[1].trim())).toEqual(['Pago', 'Pendente', 'Cancelado', '', ''])
  })
})
