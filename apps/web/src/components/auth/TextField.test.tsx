import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { TextField } from './TextField'

function PasswordForm({ type = 'password' }: Readonly<{ type?: string }>) {
  const [value, setValue] = useState('')
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <TextField label="Senha" type={type} value={value} onChange={(event) => setValue(event.target.value)} />
      <button type="submit">Entrar</button>
    </form>
  )
}

function renderForm(type?: string) {
  const user = userEvent.setup()
  render(<PasswordForm type={type} />)
  return user
}

describe('TextField', () => {
  it('shows the password typed when the eye button is pressed', async () => {
    // Arrange
    const user = renderForm()
    await user.type(screen.getByLabelText('Senha'), 'Segura#2026')

    // Act
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))

    // Assert
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('hides the password again when the button is pressed a second time', async () => {
    // Arrange
    const user = renderForm()
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))

    // Assert
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password')
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('reaches the eye button with the keyboard, right after the field', async () => {
    // Arrange
    const user = renderForm()
    await user.click(screen.getByLabelText('Senha'))

    // Act
    await user.tab()

    // Assert
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toHaveFocus()
  })

  it('hides the password again when the form is sent', async () => {
    // Arrange
    const user = renderForm()
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))

    // Act
    await user.click(screen.getByRole('button', { name: 'Entrar' }))

    // Assert
    expect(screen.getByLabelText('Senha')).toHaveAttribute('type', 'password')
  })

  it('describes the eye button with the label of its field', () => {
    // Act
    renderForm()

    // Assert
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toHaveAccessibleDescription('Senha')
  })

  it('disables the eye button together with its field', () => {
    // Act
    render(<TextField label="Senha" type="password" value="" onChange={() => {}} disabled />)

    // Assert
    expect(screen.getByRole('button', { name: 'Mostrar senha' })).toBeDisabled()
  })

  it('has no eye button in a field that is not a password', () => {
    // Act
    renderForm('email')

    // Assert
    expect(screen.queryByRole('button', { name: 'Mostrar senha' })).not.toBeInTheDocument()
  })
})
