import { APPOINTMENT_MESSAGES } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appointmentsApi, patientsApi } from '@/lib/api'
import { remindersApi, scheduleBlocksApi, scheduleSettingsApi } from '@/lib/schedule-api'
import { renderAt } from '@/test/render'
import { pageRegions } from '@/test/toast'
import { NO_SETTINGS } from './block-fixtures'
import { appointment, PATIENTS, PEDRO_ID } from './fixtures'
import { OFFLINE } from './test-support'
import { SchedulePage } from './SchedulePage'
import { choose } from '@/test/choose'
import { wideScreen } from '@/test/wide-screen'

function renderSchedule(entry: Parameters<typeof renderAt>[0] = '/schedule') {
  return renderAt(entry, '/schedule', <SchedulePage />)
}

describe('SchedulePage', () => {
  beforeEach(() => {
    wideScreen()
    vi.useFakeTimers({ now: new Date('2026-12-16T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(scheduleBlocksApi, 'list').mockResolvedValue({ blocks: [] })
    vi.spyOn(scheduleSettingsApi, 'get').mockResolvedValue(NO_SETTINGS)
    vi.spyOn(remindersApi, 'declined').mockResolvedValue({ reminders: [] })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.useRealTimers()
    vi.unstubAllGlobals()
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
    expect(within(thursday).getByRole('link')).toHaveAccessibleName('09:00 às 09:50, Pedro Reis, Orientação parental, Agendado')
    const wednesday = screen.getByRole('region', { name: /quarta-feira, 16\/12/i })
    expect(within(wednesday).getByRole('link')).toHaveAccessibleName('14:00 às 14:50, Maria Oliveira, Atendimento, Próximo')
    expect(pageRegions().map((day) => day.getAttribute('aria-label'))).toHaveLength(7)
    expect(list).toHaveBeenCalledWith({ from: '2026-12-14', to: '2026-12-20', patientId: null })
  })

  it('#64 · without a connection, a week already read stays on the screen', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [appointment('2026-12-16T17:00:00.000Z')] })
    const { user } = renderSchedule()
    await screen.findByRole('link', { name: /Maria Oliveira/ })
    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))
    await screen.findByRole('region', { name: /quarta-feira, 23\/12/i })
    list.mockRejectedValue(OFFLINE)
    onlineManager.setOnline(false)

    // Act
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }))

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Maria Oliveira/ })).toBeInTheDocument()
  })

  it('#64 · the patients of the filter that did not load do not show as "Todos os pacientes"', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    vi.mocked(patientsApi.list).mockRejectedValue(OFFLINE)
    vi.spyOn(patientsApi, 'get').mockRejectedValue(OFFLINE)

    // Act
    renderSchedule(`/schedule?patientId=${PEDRO_ID}`)

    // Assert
    expect(await screen.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    expect(screen.getByLabelText('Filtrar por paciente')).toHaveTextContent('Paciente selecionado')
  })

  it('AC-12 · "Próxima semana" shows the next week', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule()
    await screen.findByText(APPOINTMENT_MESSAGES.emptyWeek)

    // Act
    await user.click(screen.getByRole('button', { name: 'Próxima semana' }))

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-21', to: '2026-12-27', patientId: null }))
  })

  it('AC-12 · "Semana anterior" shows the week before', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule()
    await screen.findByText(APPOINTMENT_MESSAGES.emptyWeek)

    // Act
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }))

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

    // Act
    await choose(user, 'Filtrar por paciente', 'Pedro Reis')

    // Assert
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ from: '2026-12-14', to: '2026-12-20', patientId: PEDRO_ID }))
  })

  it('AC-14 · "Todos os pacientes" removes the filter', async () => {
    // Arrange
    const list = vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })
    const { user } = renderSchedule(`/schedule?patientId=${PEDRO_ID}`)

    // Act
    await choose(user, 'Filtrar por paciente', 'Todos os pacientes')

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
    expect(screen.getByRole('link', { name: 'Novo atendimento' })).toHaveAttribute('href', '/schedule/new?date=2026-12-16')
  })

  it('AC-15 · an empty day offers to schedule on that day', async () => {
    // Arrange
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [] })

    // Act
    renderSchedule('/schedule?view=day&date=2026-12-18')

    // Assert
    expect(await screen.findByText(APPOINTMENT_MESSAGES.emptyDay)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Novo atendimento' })).toHaveAttribute('href', '/schedule/new?date=2026-12-18')
  })

  it('AC-16 · shows the times in Brasília even in a device in Lisbon', async () => {
    // Arrange
    vi.stubEnv('TZ', 'Europe/Lisbon')
    vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments: [appointment('2026-12-17T02:30:00.000Z')] })

    // Act
    renderSchedule()

    // Assert
    const wednesday = await screen.findByRole('region', { name: /quarta-feira, 16\/12/i })
    expect(await within(wednesday).findByRole('link')).toHaveAccessibleName('23:30 às 00:20, Maria Oliveira, Atendimento, Próximo')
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
    expect(cancelled).toHaveTextContent('14:00, cancelado')
    expect(within(cancelled).getByText('Maria Oliveira')).toHaveClass('line-through')
    expect(kept).not.toHaveTextContent('cancelado')
    expect(within(kept).getByText('Maria Oliveira')).not.toHaveClass('line-through')
  })

  // SPEC-023 · The new schedule. SPEC-007, AC-15 (the payment in the schedule) gave place to these states
  describe('SPEC-023', () => {
    const at = (time: string, overrides: object = {}) => appointment(`2026-12-16T${time}:00.000Z`, { id: time, ...overrides })
    const DAY = '/schedule?view=day&date=2026-12-16'
    const show = (...appointments: ReturnType<typeof at>[]) => vi.spyOn(appointmentsApi, 'list').mockResolvedValue({ appointments })
    const sessions = () => screen.findAllByRole('link', { name: /Maria Oliveira/ })

    beforeEach(() => {
      // 12:00 in Brasília
      vi.setSystemTime(new Date('2026-12-16T15:00:00Z'))
    })

    it('AC-1 · the title is the week, and today is highlighted among its days', async () => {
      // Arrange
      show()

      // Act
      renderSchedule()

      // Assert
      expect(await screen.findByText('Hoje, 16')).toHaveClass('bg-primary')
      expect(screen.getByRole('heading', { name: '14 a 20 de dezembro' })).toBeInTheDocument()
      expect(screen.getByText('Seg 14')).not.toHaveClass('bg-primary')
    })

    it('AC-2 · each state has its text and its color', async () => {
      // Arrange
      show(
        at('11:00', { needsNote: true }),
        at('12:00'),
        at('13:00', { missed: 'unnotified' }),
        at('17:00'),
        at('18:00'),
        at('19:00', { status: 'cancelled', paymentStatus: 'cancelled' }),
      )

      // Act
      renderSchedule(DAY)

      // Assert
      const links = await sessions()
      expect(links.map((link) => link.getAttribute('aria-label')?.split('Atendimento, ')[1])).toEqual(['Falta a evolução', 'Concluído', 'Faltou', 'Próximo', 'Agendado', 'Cancelado'])
      expect(links.map((link) => [...link.classList].find((name) => name.startsWith('bg-')))).toEqual(['bg-warning-soft', 'bg-subtle', 'bg-subtle', 'bg-brand', 'bg-scheduled', 'bg-surface'])
    })

    it('AC-6 · as the minutes pass, the session that starts is no longer the next one', async () => {
      // Arrange
      show(at('15:01', { needsNote: true }), at('17:00'))
      renderSchedule(DAY)
      const [first] = await sessions()
      const before = first.textContent

      // Act
      await act(() => vi.advanceTimersByTimeAsync(2 * 60_000))

      // Assert
      expect(before).toContain('Próximo')
      expect(first).toHaveTextContent('Falta a evolução')
      expect((await sessions())[1]).toHaveTextContent('Próximo')
    })

    it.each([
      ['between two sessions, from now on', DAY, ['Livre das 12:00 às 16:00.']],
      ['not with a filter', `${DAY}&patientId=${PEDRO_ID}`, []],
      ['not in the week', '/schedule?date=2026-12-16', []],
      ['not on a day that has passed', '/schedule?view=day&date=2026-12-15', []],
    ])('AC-7 · offers the free time %s', async (_, address, texts) => {
      // Arrange
      show(at('12:00'), at('19:00'), appointment('2026-12-15T12:00:00.000Z', { id: 'y1' }), appointment('2026-12-15T19:00:00.000Z', { id: 'y2' }))

      // Act
      renderSchedule(address)

      // Assert
      await sessions()
      expect(screen.queryAllByText(/^Livre das/).map(({ textContent }) => textContent)).toEqual(texts)
    })

    it('AC-7 · a day blocked as a whole offers no free time', async () => {
      // Arrange
      show(at('12:00'), at('19:00'))
      vi.mocked(scheduleBlocksApi.list).mockResolvedValue({
        blocks: [{ id: 'b1', reason: 'vacation', from: '2026-12-16', to: '2026-12-16', startTime: null, endTime: null, weekly: false }],
      })

      // Act
      renderSchedule(DAY)

      // Assert
      await sessions()
      expect(screen.queryByText(/^Livre das/)).not.toBeInTheDocument()
    })

    it.each([
      ['today', DAY, ['234px']],
      ['another day', '/schedule?view=day&date=2026-12-17', []],
    ])('AC-6 · the line and the time of now are only in the grid of today: %s', async (_, address, tops) => {
      // Arrange
      show()

      // Act
      const { container } = renderSchedule(address)

      // Assert
      await screen.findByText(APPOINTMENT_MESSAGES.emptyDay)
      expect([...container.querySelectorAll<HTMLElement>('li.bg-primary')].map((line) => line.style.top)).toEqual(tops)
      expect(screen.getByText('12:00').classList.contains('bg-primary')).toBe(tops.length > 0)
    })

    it('AC-6 · before the first hour of the grid there is no line', async () => {
      // Arrange
      vi.setSystemTime(new Date('2026-12-16T10:30:00Z'))
      show()

      // Act
      const { container } = renderSchedule(DAY)

      // Assert
      await screen.findByText(APPOINTMENT_MESSAGES.emptyDay)
      expect(container.querySelector('li.bg-primary')).not.toBeInTheDocument()
    })

    it.each([
      ['alone', [at('17:00')], '14:00Maria OliveiraPróximo'],
      ['beside another', [at('17:00'), at('17:10', { patientName: 'Pedro Reis' })], 'Maria Oliveira14:00, Próximo'],
    ])('AC-5 · in the day, a session %s shows the time, the name and the state', async (_, appointments, text) => {
      // Arrange
      show(...appointments)

      // Act
      renderSchedule(DAY)

      // Assert
      expect((await sessions())[0]).toHaveTextContent(text)
    })

    it('AC-2 · in the week, a session of 30 minutes still says its state', async () => {
      // Arrange
      show(at('11:00', { needsNote: true, durationMinutes: 30 }))

      // Act
      renderSchedule()

      // Assert
      expect((await sessions())[0]).toHaveTextContent('Maria Oliveira08:00, sem evolução')
    })

    it('AC-8 · on the phone, a screen reader hears the day chosen', async () => {
      // Arrange
      vi.unstubAllGlobals()
      show()
      const { user } = renderSchedule('/schedule?date=2026-12-07')

      // Act
      await user.click(screen.getByRole('button', { name: 'Próxima semana' }))

      // Assert
      expect(screen.getByText('segunda-feira, 14/12', { selector: 'output' })).toBeInTheDocument()
    })

    it('AC-7 · "Agendar aqui" opens the form with the day and the time', async () => {
      // Arrange
      show(at('12:00'), at('19:00'))

      // Act
      renderSchedule(DAY)

      // Assert
      expect(await screen.findByRole('link', { name: 'Agendar aqui' })).toHaveAttribute('href', '/schedule/new?date=2026-12-16&time=12:00')
    })

    it('AC-8 · on the phone, one day is shown, with the days of its week to choose from', async () => {
      // Arrange
      vi.unstubAllGlobals()
      show(at('17:00'))
      const { user } = renderSchedule('/schedule?view=week&date=2026-12-16')
      await sessions()
      const strip = within(screen.getByRole('group', { name: 'Dias da semana' }))
      const current = strip.getAllByRole('button').filter((button) => button.getAttribute('aria-current') === 'date')

      // Act
      await user.click(strip.getByRole('button', { name: /sexta-feira, 18\/12/ }))

      // Assert
      expect(screen.getByRole('heading', { name: 'Dezembro' })).toBeInTheDocument()
      expect(current.map((button) => button.getAttribute('aria-label'))).toEqual(['quarta-feira, 16/12, hoje'])
      expect(pageRegions()).toHaveLength(1)
      expect(await screen.findByRole('region', { name: 'sexta-feira, 18/12' })).toBeInTheDocument()
    })

    it('AC-9 · on the phone, the arrows keep the day of the week', async () => {
      // Arrange
      vi.unstubAllGlobals()
      show()
      const { user } = renderSchedule('/schedule?date=2026-12-16')

      // Act
      await user.click(screen.getByRole('button', { name: 'Próxima semana' }))

      // Assert
      expect(screen.getByTestId('path')).toHaveTextContent('/schedule?date=2026-12-23')
    })

    it('AC-9 · in the day, the arrows move one day', async () => {
      // Arrange
      show()
      const { user } = renderSchedule(DAY)

      // Act
      await user.click(screen.getByRole('button', { name: 'Dia anterior' }))

      // Assert
      expect(screen.getByRole('heading', { name: 'Terça, 15 de dezembro' })).toBeInTheDocument()
    })

    it('AC-10 · of a week without today, "Novo atendimento" starts from its Monday', async () => {
      // Arrange
      show()

      // Act
      renderSchedule('/schedule?date=2026-12-24')

      // Assert
      expect(await screen.findByRole('link', { name: 'Novo atendimento' })).toHaveAttribute('href', '/schedule/new?date=2026-12-21')
    })

    it('AC-28 · while it loads, it does not say that there is nothing', () => {
      // Arrange
      vi.spyOn(appointmentsApi, 'list').mockReturnValue(new Promise(() => {}))

      // Act
      renderSchedule()

      // Assert
      expect(screen.getByText('Carregando...')).toBeInTheDocument()
      expect(screen.queryByText(APPOINTMENT_MESSAGES.emptyWeek)).not.toBeInTheDocument()
    })
  })
})
