import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { FormAlert } from './AuthLayout'

/** Two forms, the first always refused with the same text, with its alert inside or outside of it. */
function Forms({ outside = false }: Readonly<{ outside?: boolean }>) {
  const [error, setError] = useState('')
  const [typed, setTyped] = useState('')
  const alert = error && <FormAlert form={outside ? 'refused' : undefined}>{error}</FormAlert>
  return (
    <>
      <form
        id="refused"
        onSubmit={(event) => {
          event.preventDefault()
          setError('Confira os campos destacados.')
        }}
      >
        <input aria-label="Nome" value={typed} onChange={(event) => setTyped(event.target.value)} />
        {!outside && alert}
        <button type="submit">Salvar</button>
      </form>
      {outside && alert}
      <form onSubmit={(event) => event.preventDefault()}>
        <button type="submit">Outro formulário</button>
      </form>
    </>
  )
}

// A screen reader announces an alert when it enters the page: the same element with the same text says nothing
describe('FormAlert', () => {
  it.each([
    ['inside', false],
    ['outside', true],
  ])('#170 · enters the page again at each refusal, %s its form', async (_, outside) => {
    // Arrange
    const user = userEvent.setup()
    render(<Forms outside={outside} />)
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    const first = screen.getByRole('alert')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    // Assert
    expect(first).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Confira os campos destacados.')
  })

  it.each([
    ['typing', (user: ReturnType<typeof userEvent.setup>) => user.type(screen.getByLabelText('Nome'), 'Ana')],
    ['sending another form', (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Outro formulário' }))],
  ])('#170 · %s does not announce it again', async (_, act) => {
    // Arrange
    const user = userEvent.setup()
    render(<Forms />)
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    const first = screen.getByRole('alert')

    // Act
    await act(user)

    // Assert
    expect(first).toBeInTheDocument()
  })
})
