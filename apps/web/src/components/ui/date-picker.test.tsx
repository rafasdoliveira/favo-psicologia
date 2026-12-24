import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DatePicker, DateRangePicker, type DateRange } from './date-picker'

function renderDate(initial = '', props: { max?: string; disabled?: boolean } = {}) {
  const onChange = vi.fn<(value: string) => void>()
  function Field() {
    const [value, setValue] = useState(initial)
    return (
      <>
        <label htmlFor="date">Data</label>
        <DatePicker
          id="date"
          label="Data"
          {...props}
          value={value}
          onChange={(next) => {
            onChange(next)
            setValue(next)
          }}
        />
      </>
    )
  }
  render(<Field />)
  return { user: userEvent.setup(), onChange }
}

function renderPeriod(initial: DateRange) {
  const onChange = vi.fn<(value: DateRange) => void>()
  function Field() {
    const [value, setValue] = useState(initial)
    return (
      <DateRangePicker
        name="Período"
        labels={{ from: 'De', to: 'até' }}
        value={value}
        onChange={(next) => {
          onChange(next)
          setValue(next)
        }}
      />
    )
  }
  render(<Field />)
  return { user: userEvent.setup(), onChange }
}

const field = () => screen.getByLabelText('Data')
const openButton = () => screen.getByRole('button', { name: /^Abrir calendário: Data/ })
const day = (name: RegExp) => within(screen.getByRole('dialog')).getByRole('button', { name })

describe('DatePicker', () => {
  it('a date typed only with digits gets its slashes and is kept as YYYY-MM-DD', async () => {
    // Arrange
    const { user, onChange } = renderDate()

    // Act
    await user.type(field(), '15122026')

    // Assert
    expect(field()).toHaveValue('15/12/2026')
    expect(onChange).toHaveBeenLastCalledWith('2026-12-15')
  })

  it('a date without the zeros is completed also by Enter, before the form is sent', async () => {
    // Arrange
    const { user, onChange } = renderDate()
    await user.click(field())
    await user.paste('5/12/2026')

    // Act
    await user.keyboard('{Enter}')

    // Assert
    expect(onChange).toHaveBeenLastCalledWith('2026-12-05')
    expect(field()).toHaveValue('05/12/2026')
  })

  it('a date erased is blank', async () => {
    // Arrange
    const { user, onChange } = renderDate('2026-12-15')

    // Act
    await user.clear(field())

    // Assert
    expect(onChange).toHaveBeenLastCalledWith('')
  })

  it('a digit corrected in the middle leaves the others in place', async () => {
    // Arrange
    const { user, onChange } = renderDate('2026-12-15')

    // Act
    await user.type(field(), '{Backspace}1', { initialSelectionStart: 5, initialSelectionEnd: 5 })

    // Assert
    expect(field()).toHaveValue('15/11/2026')
    expect(onChange).toHaveBeenLastCalledWith('2026-11-15')
  })

  it('the calendar opens in the month of the date, in Portuguese, with the weeks starting on Sunday', async () => {
    // Arrange
    const { user } = renderDate('2026-12-15')

    // Act
    await user.click(openButton())

    // Assert
    const calendar = screen.getByRole('dialog', { name: 'Calendário: Data' })
    expect(within(calendar).getByRole('grid', { name: /dezembro/i })).toBeInTheDocument()
    const weekdays = [...calendar.querySelectorAll('th')].map((header) => header.getAttribute('aria-label'))
    expect(weekdays[0]).toBe('domingo')
    expect(day(/15 de dezembro de 2026, selecionado/)).toHaveFocus()
  })

  it('a day chosen fills the field, closes the calendar and gives the focus back', async () => {
    // Arrange
    const { user, onChange } = renderDate('2026-12-15')
    await user.click(openButton())

    // Act
    await user.click(day(/20 de dezembro/))

    // Assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-12-20')
    expect(field()).toHaveValue('20/12/2026')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(openButton()).toHaveFocus())
    expect(openButton()).toHaveAccessibleName('Abrir calendário: Data, 20/12/2026')
  })

  it('the day already chosen can be chosen again', async () => {
    // Arrange
    const { user } = renderDate('2026-12-15')
    await user.click(openButton())

    // Act
    await user.click(day(/15 de dezembro/))

    // Assert
    expect(field()).toHaveValue('15/12/2026')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('works with the keyboard alone', async () => {
    // Arrange
    const { user, onChange } = renderDate('2026-12-15')
    await user.tab()
    await user.tab()

    // Act
    await user.keyboard('{Enter}{ArrowRight}{ArrowDown}{Enter}')

    // Assert
    expect(onChange).toHaveBeenLastCalledWith('2026-12-23')
  })

  it('a day after the last one allowed cannot be chosen', async () => {
    // Arrange
    const { user } = renderDate('2026-12-10', { max: '2026-12-15' })

    // Act
    await user.click(openButton())

    // Assert
    expect(day(/15 de dezembro/)).toBeEnabled()
    expect(day(/16 de dezembro/)).toBeDisabled()
  })

  it('disabled, it does not open', () => {
    // Act
    renderDate('2026-12-15', { disabled: true })

    // Assert
    expect(field()).toBeDisabled()
    expect(openButton()).toBeDisabled()
  })
})

describe('DateRangePicker', () => {
  const openPeriod = () => screen.getByRole('button', { name: /^Abrir calendário: Período/ })

  it('the first and the last day clicked are the period', async () => {
    // Arrange
    const { user, onChange } = renderPeriod({ from: '2026-12-01', to: '2026-12-31' })
    await user.click(openPeriod())
    await user.click(day(/ 5 de dezembro/))
    expect(screen.getByText('Escolha o último dia.')).toBeInTheDocument()

    // Act
    await user.click(day(/18 de dezembro/))

    // Assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ from: '2026-12-05', to: '2026-12-18' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('is announced with its name, the dates chosen and what to do', async () => {
    // Arrange
    const { user } = renderPeriod({ from: '2026-12-01', to: '2026-12-31' })
    expect(screen.getByRole('group', { name: 'Período' })).toBeInTheDocument()
    expect(openPeriod()).toHaveAccessibleName('Abrir calendário: Período, 01/12/2026 a 31/12/2026')

    // Act
    await user.click(openPeriod())

    // Assert
    expect(screen.getByRole('dialog', { name: 'Calendário: Período' })).toHaveAccessibleDescription('Escolha o primeiro dia.')
  })

  it('the days clicked from the last to the first are put in order', async () => {
    // Arrange
    const { user, onChange } = renderPeriod({ from: '2026-12-01', to: '2026-12-31' })
    await user.click(openPeriod())
    await user.click(day(/18 de dezembro/))

    // Act
    await user.click(day(/10 de dezembro/))

    // Assert
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ from: '2026-12-10', to: '2026-12-18' })
  })

  it('closed after the first day, it keeps the period it had', async () => {
    // Arrange
    const { user, onChange } = renderPeriod({ from: '2026-12-01', to: '2026-12-31' })
    await user.click(openPeriod())
    await user.click(day(/18 de dezembro/))

    // Act
    await user.keyboard('{Escape}')

    // Assert
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByLabelText('De')).toHaveValue('01/12/2026')
  })

  it('each side can be typed', async () => {
    // Arrange
    const { user, onChange } = renderPeriod({ from: '2026-12-01', to: '' })

    // Act
    await user.type(screen.getByLabelText('até'), '15122026')

    // Assert
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-12-01', to: '2026-12-15' })
  })
})
