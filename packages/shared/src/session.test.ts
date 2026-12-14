import { describe, expect, it } from 'vitest'
import { validate } from './auth.js'
import { SESSION_MESSAGES, signInSchema } from './session.js'

describe('signInSchema', () => {
  it('AC-15 · asks for the e-mail and the password when either is empty', () => {
    // Act
    const result = validate(signInSchema, { email: '  ', password: '' })

    // Assert
    expect(result).toEqual({
      success: false,
      fields: { email: SESSION_MESSAGES.missingCredentials, password: SESSION_MESSAGES.missingCredentials },
    })
  })

  it('normalizes the e-mail as the sign-up does', () => {
    // Act
    const result = validate(signInSchema, { email: ' Ana.Souza@Exemplo.com ', password: 'x' })

    // Assert
    expect(result).toEqual({ success: true, data: { email: 'ana.souza@exemplo.com', password: 'x' } })
  })
})
