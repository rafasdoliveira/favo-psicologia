import { describe, expect, it } from 'vitest'
import { SIGN_UP_MESSAGES, validate } from './auth.js'
import { PASSWORD_RESET_MESSAGES, resetPasswordSchema } from './password-reset.js'

const TOKEN = 'token-do-link'

describe('resetPasswordSchema', () => {
  it.each([undefined, null, 'texto', []])('refuses %s in place of the body', (body) => {
    // Act
    const result = validate(resetPasswordSchema, body)

    // Assert
    expect(result.success).toBe(false)
  })

  it('accepts a strong password typed twice', () => {
    // Act
    const result = validate(resetPasswordSchema, { token: TOKEN, password: 'Nova#2026', confirmation: 'Nova#2026' })

    // Assert
    expect(result).toEqual({ success: true, data: { token: TOKEN, password: 'Nova#2026', confirmation: 'Nova#2026' } })
  })

  it('AC-8 · refuses a password outside the rule of SPEC-001', () => {
    // Act
    const result = validate(resetPasswordSchema, { token: TOKEN, password: 'fraca', confirmation: 'fraca' })

    // Assert
    expect(result).toEqual({ success: false, fields: { password: SIGN_UP_MESSAGES.password } })
  })

  it('AC-8 · refuses a confirmation different from the password', () => {
    // Act
    const result = validate(resetPasswordSchema, { token: TOKEN, password: 'Nova#2026', confirmation: 'Nova#2027' })

    // Assert
    expect(result).toEqual({ success: false, fields: { confirmation: PASSWORD_RESET_MESSAGES.mismatch } })
  })

  it('AC-7 · refuses a body without the token', () => {
    // Act
    const result = validate(resetPasswordSchema, { password: 'Nova#2026', confirmation: 'Nova#2026' })

    // Assert
    expect(result.success).toBe(false)
  })
})

describe('PASSWORD_RESET_MESSAGES', () => {
  it('AC-1 · names the e-mail in the answer', () => {
    // Act
    const message = PASSWORD_RESET_MESSAGES.sent('ana@exemplo.com')

    // Assert
    expect(message).toBe('Se houver uma conta com ana@exemplo.com, enviamos um link para criar uma nova senha.')
  })
})
