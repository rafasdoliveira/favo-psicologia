import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type FormEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { Select } from './select'

const OPTIONS = [
  { value: '', label: 'Todas' },
  { value: 'paid', label: 'Pago' },
  { value: 'pending', label: 'Pendente' },
] as const

function renderSelect({ initial = '', error }: { initial?: string; error?: string } = {}) {
  const onChange = vi.fn<(value: string) => void>()
  const onSubmit = vi.fn<(event: FormEvent) => void>((event) => event.preventDefault())
  function Example() {
    const [value, setValue] = useState(initial)
    return (
      <form onSubmit={onSubmit}>
        <ChoiceField label="Situação" error={error}>
          {(props) => (
            <Select
              {...props}
              value={value}
              options={OPTIONS}
              onChange={(chosen) => {
                onChange(chosen)
                setValue(chosen)
              }}
            />
          )}
        </ChoiceField>
        <button type="button" onClick={() => setValue('gone')}>
          Valor inválido
        </button>
      </form>
    )
  }
  render(<Example />)
  return { user: userEvent.setup(), onChange, onSubmit, field: screen.getByLabelText('Situação') }
}

describe('Select', () => {
  it('#126 · is announced with its label, its value and its error', () => {
    // Act
    const { field } = renderSelect({ initial: 'paid', error: 'Escolha a situação.' })

    // Assert
    expect(screen.getByRole('combobox', { name: 'Situação' })).toBe(field)
    expect(field).toHaveTextContent('Pago')
    expect(field).toBeInvalid()
    expect(field).toHaveAccessibleDescription('Escolha a situação.')
  })

  it('#126 · opens, changes and closes with the keyboard, without sending the form', async () => {
    // Arrange
    const { user, onChange, onSubmit, field } = renderSelect()

    // Act
    await user.tab()
    await user.keyboard('{Enter}{ArrowDown}{Enter}')

    // Assert
    expect(onChange.mock.calls).toEqual([['paid']])
    expect(field).toHaveTextContent('Pago')
    expect(field).toHaveFocus()
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('#126 · the option with an empty value can be chosen again', async () => {
    // Arrange
    const { user, onChange, field } = renderSelect({ initial: 'pending' })
    await user.click(field)

    // Act
    await user.click(screen.getByRole('option', { name: 'Todas' }))

    // Assert
    expect(onChange.mock.calls).toEqual([['']])
    expect(field).toHaveTextContent('Todas')
  })

  it('#126 · does not open while its fieldset is disabled', async () => {
    // Arrange
    render(
      <fieldset disabled>
        <Select id="type" value="paid" options={OPTIONS} onChange={() => {}} />
      </fieldset>,
    )

    // Act
    await userEvent.click(screen.getByRole('combobox'))

    // Assert
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
  })

  it('#126 · Esc closes without changing', async () => {
    // Arrange
    const { user, onChange, field } = renderSelect()
    await user.click(field)

    // Act
    await user.keyboard('{ArrowDown}{Escape}')

    // Assert
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('#126 · a value that is not among the options asks to choose, and changes nothing by itself', async () => {
    // Arrange
    const { user, onChange, field } = renderSelect({ initial: 'paid' })

    // Act
    await user.click(screen.getByRole('button', { name: 'Valor inválido' }))

    // Assert
    expect(field).toHaveTextContent('Escolha')
    expect(onChange).not.toHaveBeenCalled()
  })
})
