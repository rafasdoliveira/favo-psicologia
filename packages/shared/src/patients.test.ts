import { afterEach, describe, expect, it, vi } from 'vitest'
import { validate } from './auth.js'
import {
  ageOn,
  DEFAULT_PAGE_SIZE,
  formatCpf,
  formatPhone,
  isValidCpf,
  PAGE_SIZES,
  patientListQuerySchema,
  patientSchema,
  patientSearchKey,
  PATIENT_MESSAGES,
  searchKey,
  todayInSaoPaulo,
} from './patients.js'

const ADULT = {
  name: 'Maria Oliveira',
  birthDate: '1990-05-20',
  phone: '(11) 91234-5678',
}

const GUARDIAN = { name: 'Paula Oliveira', relationship: 'Mãe', phone: '11 3456-7890' }

describe('patientSchema', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('AC-1 · accepts an adult with name, date of birth and phone, keeping only the digits of the phone', () => {
    // Act
    const result = validate(patientSchema, ADULT)

    // Assert
    expect(result).toEqual({
      success: true,
      data: { ...ADULT, phone: '11912345678', socialName: null, email: null, cpf: null, guardians: [] },
    })
  })

  it('AC-2 · accepts an underage patient with a guardian and no phone of their own', () => {
    // Arrange
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z') })

    // Act
    const result = validate(patientSchema, { name: 'Lucas Lima', birthDate: '2015-03-10', guardians: [GUARDIAN] })

    // Assert
    expect(result.success && result.data.guardians).toEqual([
      { ...GUARDIAN, phone: '1134567890', email: null },
    ])
  })

  it.each([
    ['name', { name: 'Al' }, PATIENT_MESSAGES.name],
    ['birthDate', { birthDate: '' }, PATIENT_MESSAGES.birthDate],
    ['birthDate', { birthDate: '2999-01-01' }, PATIENT_MESSAGES.birthDateInvalid],
    ['birthDate', { birthDate: '1850-01-01' }, PATIENT_MESSAGES.birthDateInvalid],
    ['birthDate', { birthDate: '1990-02-30' }, PATIENT_MESSAGES.birthDateInvalid],
    ['phone', { phone: '91234-5678' }, PATIENT_MESSAGES.phone],
    ['phone', { phone: '' }, PATIENT_MESSAGES.phone],
    ['email', { email: 'maria@' }, PATIENT_MESSAGES.email],
    ['cpf', { cpf: '123.456.789-00' }, PATIENT_MESSAGES.cpf],
    ['cpf', { cpf: '111.111.111-11' }, PATIENT_MESSAGES.cpf],
  ])('AC-10 · refuses the field %s out of its rule', (field, change, message) => {
    // Act
    const result = validate(patientSchema, { ...ADULT, ...change })

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })

  it.each([
    ['guardians.0.name', { name: 'Pa' }, PATIENT_MESSAGES.guardianName],
    ['guardians.0.relationship', { relationship: 'M' }, PATIENT_MESSAGES.relationship],
    ['guardians.0.phone', { phone: '' }, PATIENT_MESSAGES.phone],
    ['guardians.0.email', { email: 'paula@' }, PATIENT_MESSAGES.email],
  ])('AC-10 · refuses the guardian field %s out of its rule', (field, change, message) => {
    // Act
    const result = validate(patientSchema, { ...ADULT, guardians: [{ ...GUARDIAN, ...change }] })

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })

  it('AC-10 · refuses more than 4 guardians', () => {
    // Act
    const result = validate(patientSchema, { ...ADULT, guardians: Array(5).fill(GUARDIAN) })

    // Assert
    expect(result).toEqual({ success: false, fields: { guardians: PATIENT_MESSAGES.tooManyGuardians } })
  })

  it('AC-10 · accepts a date of birth exactly 120 years ago', () => {
    // Arrange
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z') })

    // Act
    const result = validate(patientSchema, { ...ADULT, birthDate: '1906-12-14' })

    // Assert
    expect(result.success).toBe(true)
  })

  it('AC-10 · refuses a date of birth one day more than 120 years ago', () => {
    // Arrange
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z') })

    // Act
    const result = validate(patientSchema, { ...ADULT, birthDate: '1906-12-13' })

    // Assert
    expect(result).toEqual({ success: false, fields: { birthDate: PATIENT_MESSAGES.birthDateInvalid } })
  })

  it('AC-10 · refuses a social name over 200 characters with a message in Portuguese', () => {
    // Act
    const result = validate(patientSchema, { ...ADULT, socialName: `  ${'a'.repeat(201)}  ` })

    // Assert
    expect(result).toEqual({ success: false, fields: { socialName: PATIENT_MESSAGES.socialName } })
  })

  it('AC-10 · trims the social name before counting it', () => {
    // Act
    const result = validate(patientSchema, { ...ADULT, socialName: `  ${'a'.repeat(200)}  ` })

    // Assert
    expect(result.success && result.data.socialName).toBe('a'.repeat(200))
  })

  it('AC-11 · refuses an underage patient without a guardian', () => {
    // Arrange
    vi.useFakeTimers({ now: new Date('2026-12-14T15:00:00Z') })

    // Act
    const result = validate(patientSchema, { ...ADULT, birthDate: '2015-03-10' })

    // Assert
    expect(result).toEqual({ success: false, fields: { guardians: PATIENT_MESSAGES.guardianRequired } })
  })

  it('AC-20 · treats as of age a patient whose 18th birthday is today in São Paulo, though it is already the next day in UTC', () => {
    // Arrange: 23:30 in São Paulo on 2026-12-14 is already 2026-12-15 in UTC
    vi.useFakeTimers({ now: new Date('2026-12-15T02:30:00Z') })

    // Act
    const result = validate(patientSchema, { ...ADULT, birthDate: '2008-12-14' })

    // Assert
    expect(result.success).toBe(true)
  })

  it('AC-20 · requires a guardian for a patient who turns 18 tomorrow in São Paulo, though it is already that day in UTC', () => {
    // Arrange
    vi.useFakeTimers({ now: new Date('2026-12-15T02:30:00Z') })

    // Act
    const result = validate(patientSchema, { ...ADULT, birthDate: '2008-12-15' })

    // Assert
    expect(result).toEqual({ success: false, fields: { guardians: PATIENT_MESSAGES.guardianRequired } })
  })

  it('AC-15 · drops an account or user id sent in the body', () => {
    // Act
    const result = validate(patientSchema, { ...ADULT, accountId: 'outra-conta', userId: 'outra-pessoa' })

    // Assert
    expect(result.success && Object.keys(result.data)).not.toContain('accountId')
    expect(result.success && Object.keys(result.data)).not.toContain('userId')
  })
})

describe('patientListQuerySchema', () => {
  it('AC-18 · uses page 1 and 10 per page when absent', () => {
    // Act
    const result = validate(patientListQuerySchema, {})

    // Assert
    expect(result).toEqual({ success: true, data: { search: '', status: 'active', page: 1, size: 10 } })
  })

  it('#125 · offers 10, 20 or 50 per page, 10 at first', () => {
    // Assert
    expect([PAGE_SIZES, DEFAULT_PAGE_SIZE]).toEqual([[10, 20, 50], 10])
  })

  it.each([
    [{ size: '0' }, 'size', PATIENT_MESSAGES.size],
    [{ size: '101' }, 'size', PATIENT_MESSAGES.size],
    [{ size: '2.5' }, 'size', PATIENT_MESSAGES.size],
    [{ page: '0' }, 'page', PATIENT_MESSAGES.page],
    [{ page: 'abc' }, 'page', PATIENT_MESSAGES.page],
    [{ page: '1000001' }, 'page', PATIENT_MESSAGES.page],
    [{ status: 'inactive' }, 'status', PATIENT_MESSAGES.status],
    [{ search: 'a'.repeat(201) }, 'search', PATIENT_MESSAGES.search],
  ])('AC-19 · refuses %o', (query, field, message) => {
    // Act
    const result = validate(patientListQuerySchema, query)

    // Assert
    expect(result).toEqual({ success: false, fields: { [field]: message } })
  })
})

describe('patient helpers', () => {
  it('AC-5 · patientSearchKey keeps the full and the social name apart, so a search cannot span both', () => {
    // Act
    const key = patientSearchKey('Maria Oliveira', 'Mari')

    // Assert
    expect(key.includes(searchKey('oliveira mari'))).toBe(false)
    expect(key.includes(searchKey('Mari'))).toBe(true)
  })

  it('AC-5 · searchKey ignores accents and case', () => {
    // Act
    const key = searchKey('  JOÃO Conceição ')

    // Assert
    expect(key).toBe('joao conceicao')
  })

  it('AC-4 · ageOn counts whole years, the birthday included', () => {
    // Act
    const ages = [ageOn('2008-12-14', '2026-12-14'), ageOn('2008-12-15', '2026-12-14'), ageOn('2008-02-29', '2026-02-28')]

    // Assert
    expect(ages).toEqual([18, 17, 17])
  })

  it('AC-20 · todayInSaoPaulo is the date in São Paulo, not in UTC', () => {
    // Act
    const today = todayInSaoPaulo(new Date('2026-12-15T02:30:00Z'))

    // Assert
    expect(today).toBe('2026-12-14')
  })

  it('formats a phone and a CPF for the screen', () => {
    // Act
    const shown = [formatPhone('11912345678'), formatPhone('1134567890'), formatCpf('52998224725')]

    // Assert
    expect(shown).toEqual(['(11) 91234-5678', '(11) 3456-7890', '529.982.247-25'])
  })

  it('AC-10 · isValidCpf checks the check digits', () => {
    // Act
    const results = [isValidCpf('52998224725'), isValidCpf('52998224726'), isValidCpf('00000000000')]

    // Assert
    expect(results).toEqual([true, false, false])
  })
})

