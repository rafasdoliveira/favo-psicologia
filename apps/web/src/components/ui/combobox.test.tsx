import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type FormEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { Combobox } from './combobox'

const OPTIONS = [
  { value: '', label: 'Todos os pacientes' },
  { value: 'p1', label: 'Ana Souza' },
  { value: 'p2', label: 'José da Silva' },
  { value: 'p3', label: 'José da Silva' },
  { value: 'p4', label: 'Zilda Souza' },
]

function renderCombobox({ initial = 'p1', error }: { initial?: string; error?: string } = {}) {
  const onChange = vi.fn<(value: string) => void>()
  const onSubmit = vi.fn<(event: FormEvent) => void>((event) => event.preventDefault())
  function Example() {
    const [value, setValue] = useState(initial)
    return (
      <form onSubmit={onSubmit}>
        <ChoiceField label="Paciente" error={error}>
          {(props) => (
            <Combobox
              {...props}
              value={value}
              options={OPTIONS}
              searchLabel="Buscar paciente"
              listLabel="Pacientes"
              empty="Nenhum paciente encontrado."
              onChange={(chosen) => {
                onChange(chosen)
                setValue(chosen)
              }}
            />
          )}
        </ChoiceField>
      </form>
    )
  }
  render(<Example />)
  return { user: userEvent.setup(), onChange, onSubmit, field: screen.getByLabelText('Paciente') }
}

const shown = () => screen.queryAllByRole('option').map((option) => option.textContent)

describe('Combobox', () => {
  it('#126 · is announced with its label, its value and its error', () => {
    // Act
    const { field } = renderCombobox({ error: 'Escolha o paciente.' })

    // Assert
    expect(screen.getByRole('combobox', { name: 'Paciente' })).toBe(field)
    expect(field).toHaveTextContent('Ana Souza')
    expect(field).toBeInvalid()
    expect(field).toHaveAccessibleDescription('Escolha o paciente.')
  })

  it.each([
    ['souza', ['Ana Souza', 'Zilda Souza']],
    ['JOSE', ['José da Silva', 'José da Silva']],
    ['silva jo', ['José da Silva', 'José da Silva']],
    ['souza ', ['Ana Souza', 'Zilda Souza']],
  ])('#126 · typing "%s" finds by part of the name', async (text, names) => {
    // Arrange
    const { user, field } = renderCombobox()
    await user.click(field)

    // Act
    await user.keyboard(text)

    // Assert
    expect(shown()).toEqual(names)
  })

  it('#126 · says when nothing was found', async () => {
    // Arrange
    const { user, field } = renderCombobox()
    await user.click(field)

    // Act
    await user.keyboard('xyz')

    // Assert
    expect(screen.getByText('Nenhum paciente encontrado.').closest('[aria-live="polite"]')).toBeInTheDocument()
    expect(shown()).toEqual([])
  })

  it('#126 · opens, searches, chooses and closes with the keyboard, without sending the form', async () => {
    // Arrange
    const { user, onChange, onSubmit, field } = renderCombobox()

    // Act
    await user.tab()
    await user.keyboard('{ArrowDown}jose{ArrowDown}{Enter}')

    // Assert
    expect(onChange.mock.calls).toEqual([['p3']])
    expect(field).toHaveTextContent('José da Silva')
    expect(field).toHaveFocus()
    expect(screen.queryByRole('option')).not.toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('#126 · the option with an empty value can be chosen', async () => {
    // Arrange
    const { user, onChange, field } = renderCombobox()
    await user.click(field)

    // Act
    await user.click(screen.getByRole('option', { name: 'Todos os pacientes' }))

    // Assert
    expect(onChange.mock.calls).toEqual([['']])
  })

  it('#126 · opens on the current choice, and tells which one it is', async () => {
    // Arrange
    const { user, field } = renderCombobox({ initial: 'p4' })

    // Act
    await user.click(field)

    // Assert
    expect(screen.getByRole('option', { checked: true })).toHaveTextContent('Zilda Souza')
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent('Zilda Souza')
  })

  it('#126 · finds an option by the label it has now, when it changed with the list open', async () => {
    // Arrange
    const field = (label: string) => (
      <Combobox
        id="patient"
        value="p1"
        options={[OPTIONS[0], { value: 'p1', label }]}
        onChange={() => {}}
        searchLabel="Buscar paciente"
        listLabel="Pacientes"
        empty="Nenhum paciente encontrado."
      />
    )
    const user = userEvent.setup()
    const { rerender } = render(field('Paciente selecionado'))
    await user.click(screen.getByRole('combobox'))
    rerender(field('Pedro Reis'))

    // Act
    await user.keyboard('pedro')

    // Assert
    expect(shown()).toEqual(['Pedro Reis'])
  })
})
