import { useState } from 'react'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { NewPasswordField } from './NewPasswordField'

function renderField(error?: string) {
  function Field() {
    const [value, setValue] = useState('')
    return <NewPasswordField label="Senha" value={value} onChange={(event) => setValue(event.target.value)} error={error} />
  }
  render(<Field />)
  return userEvent.setup()
}

const requirements = () =>
  within(screen.getByRole('list', { name: 'Requisitos da senha' }))
    .getAllByRole('listitem')
    .map((item) => item.textContent?.trim())

describe('#131 · NewPasswordField', () => {
  it('tells in text which requirements are met while she types', async () => {
    // Arrange
    const user = renderField()

    // Act
    await user.type(screen.getByLabelText('Senha'), 'Segura2')

    // Assert
    expect(requirements()).toEqual([
      'De 8 a 128 caracteres: falta.',
      'Letra maiúscula: atendido.',
      'Letra minúscula: atendido.',
      'Número: atendido.',
      'Caractere especial: falta.',
    ])
  })

  it('a requirement no longer met goes back to missing', async () => {
    // Arrange
    const user = renderField()
    await user.type(screen.getByLabelText('Senha'), 'Segura#2')

    // Act
    await user.keyboard('{Backspace}')

    // Assert
    expect(requirements()).toContain('Número: falta.')
  })

  it('with an error, the field is read with it and the requirements stay', () => {
    // Act
    renderField('A senha é fraca.')

    // Assert
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('A senha é fraca.')
    expect(requirements()).toHaveLength(5)
  })

  it('the error goes away once the new password meets every requirement', async () => {
    // Arrange
    const user = renderField('A senha é fraca.')
    await user.type(screen.getByLabelText('Senha'), 'Segura#202')
    expect(screen.queryByText('A senha é fraca.')).not.toBeInTheDocument()

    // Act
    await user.clear(screen.getByLabelText('Senha'))

    // Assert
    expect(screen.getByText('A senha é fraca.')).toBeInTheDocument()
  })

  it('without an error, the requirements describe the field', () => {
    // Act
    renderField()

    // Assert
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(/De 8 a 128 caracteres: falta\./)
  })

  it('what is missing is announced only once she stops typing', async () => {
    // Arrange
    const user = renderField()

    // Act
    await user.type(screen.getByLabelText('Senha'), 'Segura2026')

    // Assert
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(await screen.findByText('Falta: caractere especial.', {}, { timeout: 3000 })).toBe(screen.getByRole('status'))
  })
})
