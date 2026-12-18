import { describe, expect, it } from 'vitest'
import { validate } from './auth.js'
import { accountListQuerySchema, PLATFORM_ADMIN_MESSAGES } from './platform-admin.js'

// SPEC-017 · Find the accounts and follow their use as the platform admin
describe('accountListQuerySchema', () => {
  it('AC-5 · keeps the search, without the spaces around it', () => {
    // Act
    const result = validate(accountListQuerySchema, { search: '  lima ' })

    // Assert
    expect(result).toMatchObject({ success: true, data: { search: 'lima' } })
  })

  it.each([
    ['deactivated', 'deactivated'],
    [undefined, undefined],
    ['', undefined],
  ])('AC-6 · takes the status %s as %s', (status, expected) => {
    // Act
    const result = validate(accountListQuerySchema, { status })

    // Assert
    expect(result.success && result.data.status).toBe(expected)
  })

  it.each([
    [{ from: '2026-03-01', to: '2026-03-31' }, ['2026-03-01', '2026-03-31']],
    [{ from: '', to: '2026-03-31' }, [undefined, '2026-03-31']],
    [{ from: '2026-03-01' }, ['2026-03-01', undefined]],
  ])('AC-7 · accepts the period %o, a blank side left open', (period, expected) => {
    // Act
    const result = validate(accountListQuerySchema, period)

    // Assert
    expect(result.success && [result.data.from, result.data.to]).toEqual(expected)
  })

  it('AC-11 · refuses a start after the end, next to the dates', () => {
    // Act
    const result = validate(accountListQuerySchema, { from: '2026-04-01', to: '2026-03-31' })

    // Assert
    expect(result).toEqual({ success: false, fields: { to: PLATFORM_ADMIN_MESSAGES.period } })
  })

  it.each([
    [{ from: '2026-02-30' }, { from: 'Informe uma data válida.' }],
    [{ status: 'all' }, { status: 'Escolha uma situação válida.' }],
    [{ search: 'a'.repeat(201) }, { search: 'Informe uma busca de até 200 caracteres.' }],
  ])('AC-11 · refuses %o with the message of the field', (query, fields) => {
    // Act
    const result = validate(accountListQuerySchema, query)

    // Assert
    expect(result).toEqual({ success: false, fields })
  })
})
