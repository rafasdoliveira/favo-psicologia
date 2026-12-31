import { describe, expect, it } from 'vitest'
import { ACCOUNT_FEATURES_MESSAGES } from './account-features.js'
import { crpKey, fieldErrors, isStrongPassword, normalizeEmail, PASSWORD_RULES, signUpSchema, SIGN_UP_MESSAGES } from './auth.js'

const valid = {
  name: 'Ana Souza',
  crp: '06/123456',
  email: 'ana.souza@exemplo.com',
  password: 'Segura#2026',
  acceptedTerms: true,
  features: { seesPatients: true, subletsRooms: false },
}

function errorsOf(input: unknown) {
  const result = signUpSchema.safeParse(input)
  return result.success ? {} : fieldErrors(result.error)
}

describe('normalizeEmail', () => {
  it('AC-10 · removes the spaces around and lowers the capitals', () => {
    // Act
    const email = normalizeEmail(' Ana.Souza@Exemplo.com ')

    // Assert
    expect(email).toBe('ana.souza@exemplo.com')
  })
})

describe('crpKey', () => {
  it.each([
    ['06/000470', '06/470'],
    ['06/470', '06/470'],
    ['07/08721', '07/8721'],
    ['06/123456', '06/123456'],
    ['06/0000', '06/0'],
  ])('AC-9 · compares %s as %s', (crp, key) => {
    // Act
    const result = crpKey(crp)

    // Assert
    expect(result).toBe(key)
  })
})

describe('signUpSchema', () => {
  it('AC-10 · stores the e-mail normalized', () => {
    // Act
    const result = signUpSchema.parse({ ...valid, email: ' Ana.Souza@Exemplo.com ' })

    // Assert
    expect(result.email).toBe('ana.souza@exemplo.com')
  })

  it('accepts a complete and valid sign-up', () => {
    // Act
    const errors = errorsOf(valid)

    // Assert
    expect(errors).toEqual({})
  })

  it('SPEC-032 AC-7 · who sees patients needs a CRP', () => {
    // Act
    const errors = errorsOf({ ...valid, crp: undefined })

    // Assert
    expect(errors).toEqual({ crp: SIGN_UP_MESSAGES.crp })
  })

  it('SPEC-032 AC-3 · who only sublets rooms has the document and no CRP', () => {
    // Act
    const result = signUpSchema.parse({ ...valid, features: { seesPatients: false, subletsRooms: true }, document: '529.982.247-25' })

    // Assert
    expect(result).toMatchObject({ crp: null, document: '52998224725' })
  })

  it('AC-11 · rejects a name with fewer than 3 characters after trimming', () => {
    // Act
    const errors = errorsOf({ ...valid, name: '  Al ' })

    // Assert
    expect(errors).toEqual({ name: SIGN_UP_MESSAGES.name })
  })

  it.each(['6/12345', '00/12345', '25/12345', '06/123', '06/1234567', '06-12345'])(
    'AC-11 · rejects the CRP %s',
    (crp) => {
      // Act
      const errors = errorsOf({ ...valid, crp })

      // Assert
      expect(errors).toEqual({ crp: SIGN_UP_MESSAGES.crp })
    },
  )

  it.each(['01/1234', '24/123456', '13/98765'])('AC-11 · accepts the CRP %s', (crp) => {
    // Act
    const errors = errorsOf({ ...valid, crp })

    // Assert
    expect(errors).toEqual({})
  })

  it('AC-11 · rejects a name over 200 characters', () => {
    // Act
    const errors = errorsOf({ ...valid, name: 'A'.repeat(201) })

    // Assert
    expect(errors).toEqual({ name: SIGN_UP_MESSAGES.name })
  })

  it('AC-11 · rejects an e-mail over 254 characters', () => {
    // Act
    const errors = errorsOf({ ...valid, email: `${'a'.repeat(64)}@${'b'.repeat(186)}.com` })

    // Assert
    expect(errors).toEqual({ email: SIGN_UP_MESSAGES.email })
  })

  it('AC-11 · rejects an invalid e-mail', () => {
    // Act
    const errors = errorsOf({ ...valid, email: 'ana.souza@' })

    // Assert
    expect(errors).toEqual({ email: SIGN_UP_MESSAGES.email })
  })

  it.each([
    ['shorter than 8', 'Ab#1234'],
    ['longer than 128', `Ab#1${'a'.repeat(125)}`],
    ['without uppercase', 'segura#2026'],
    ['without lowercase', 'SEGURA#2026'],
    ['without digit', 'Segura#Senha'],
    ['without special character', 'Segura2026'],
    ['with only a space as special character', 'Segura 2026'],
  ])('AC-11 · rejects a password %s', (_case, password) => {
    // Act
    const errors = errorsOf({ ...valid, password })

    // Assert
    expect(errors).toEqual({ password: SIGN_UP_MESSAGES.password })
  })

  it('AC-11 · accepts a password with accented letters and 128 characters', () => {
    // Act
    const errors = errorsOf({ ...valid, password: `Ção#1${'a'.repeat(123)}` })

    // Assert
    expect(errors).toEqual({})
  })

  it('AC-11 · rejects the sign-up without accepting the terms', () => {
    // Act
    const errors = errorsOf({ ...valid, acceptedTerms: false })

    // Assert
    expect(errors).toEqual({ acceptedTerms: SIGN_UP_MESSAGES.acceptedTerms })
  })

  it('AC-11 · reports every missing field with its own message', () => {
    // Act
    const errors = errorsOf({})

    // Assert
    expect(errors).toEqual({
      name: SIGN_UP_MESSAGES.name,
      features: ACCOUNT_FEATURES_MESSAGES.none,
      email: SIGN_UP_MESSAGES.email,
      password: SIGN_UP_MESSAGES.password,
      acceptedTerms: SIGN_UP_MESSAGES.acceptedTerms,
    })
  })
})

describe('PASSWORD_RULES', () => {
  const unmet = (password: string) => PASSWORD_RULES.filter((rule) => !rule.isMet(password)).map((rule) => rule.label)

  it.each([
    ['Curta#1', ['De 8 a 128 caracteres']],
    [`Longa#1${'a'.repeat(122)}`, ['De 8 a 128 caracteres']],
    ['segura#2026', ['Letra maiúscula']],
    ['SEGURA#2026', ['Letra minúscula']],
    ['Segura#Senha', ['Número']],
    ['Segura2026', ['Caractere especial']],
    ['', ['De 8 a 128 caracteres', 'Letra maiúscula', 'Letra minúscula', 'Número', 'Caractere especial']],
    ['Segura#2026', []],
  ])('#131 · %j misses %j, and is strong only when it misses nothing', (password, missing) => {
    // Act
    const result = unmet(password)

    // Assert
    expect(result).toEqual(missing)
    expect(isStrongPassword(password)).toBe(missing.length === 0)
  })
})
