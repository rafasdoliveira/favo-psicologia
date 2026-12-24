import { describe, expect, it } from 'vitest'
import { ACCOUNT_MESSAGES, accountUpdateSchema, passwordChangeSchema } from './account.js'
import { SIGN_UP_MESSAGES, validate } from './auth.js'
import { PASSWORD_RESET_MESSAGES } from './password-reset.js'

const NAMES = { name: 'Ana Souza', accountName: 'Consultório Girassol' }
const CHANGE = { currentPassword: 'Antiga#2026', password: 'Nova#Senha2026', confirmation: 'Nova#Senha2026' }

// SPEC-018 · See and update my account
describe('accountUpdateSchema', () => {
  it('AC-5 · takes out the spaces around the names', () => {
    // Act
    const result = validate(accountUpdateSchema, { name: '  Ana Souza ', accountName: ' Consultório Girassol ' })

    // Assert
    expect(result).toEqual({ success: true, data: NAMES })
  })

  it.each([
    ['name', ' Al ', SIGN_UP_MESSAGES.name],
    ['name', 'a'.repeat(201), SIGN_UP_MESSAGES.name],
    ['name', undefined, SIGN_UP_MESSAGES.name],
    ['accountName', ' Al ', 'Informe o nome da conta, com 3 a 200 caracteres.'],
    ['accountName', 'a'.repeat(201), 'Informe o nome da conta, com 3 a 200 caracteres.'],
    ['accountName', undefined, 'Informe o nome da conta, com 3 a 200 caracteres.'],
  ])('AC-7 · refuses the %s "%s"', (field, value, message) => {
    // Act
    const result = validate(accountUpdateSchema, { ...NAMES, [field]: value })

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })

  it('AC-8 · drops an e-mail, a CRP and ids sent along', () => {
    // Act
    const result = validate(accountUpdateSchema, { ...NAMES, email: 'x@exemplo.com', crp: '06/1234', userId: 'x', accountId: 'x' })

    // Assert
    expect(result).toEqual({ success: true, data: NAMES })
  })
})

describe('passwordChangeSchema', () => {
  it.each([undefined, null, 'texto', []])('refuses %s in place of the body', (body) => {
    // Act
    const result = validate(passwordChangeSchema, body)

    // Assert
    expect(result.success).toBe(false)
  })

  it('AC-10 · accepts the current password and a new one typed twice', () => {
    // Act
    const result = validate(passwordChangeSchema, CHANGE)

    // Assert
    expect(result).toEqual({ success: true, data: CHANGE })
  })

  it.each([
    ['a weak password', { password: 'fraca', confirmation: 'outra' }, { password: SIGN_UP_MESSAGES.password }],
    ['different passwords', { confirmation: 'Outra#Senha2026' }, { confirmation: PASSWORD_RESET_MESSAGES.mismatch }],
    ['the current password again', { currentPassword: CHANGE.password }, { password: 'A nova senha deve ser diferente da atual.' }],
  ])('AC-14 · refuses %s', (_, change, fields) => {
    // Act
    const result = validate(passwordChangeSchema, { ...CHANGE, ...change })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it('AC-13 · refuses a blank current password', () => {
    // Act
    const result = validate(passwordChangeSchema, { ...CHANGE, currentPassword: '' })

    // Assert
    expect(result).toEqual({ success: false, fields: { currentPassword: ACCOUNT_MESSAGES.wrongPassword } })
  })
})
