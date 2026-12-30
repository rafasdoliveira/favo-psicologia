import { describe, expect, it } from 'vitest'
import { validate } from './auth.js'
import { BILLING_MESSAGES } from './billing.js'
import {
  fiscalDataSchema,
  issuingNotice,
  missingCpfText,
  RECEIPT_MESSAGES,
  receiptFileSchema,
  receiptListQuerySchema,
  receiptPayerSchema,
} from './receipts.js'

// Made-up CPFs, with valid check digits
const CPF = '39053344705'
const OTHER_CPF = '11144477735'
const DECEMBER = { from: '2026-12-01', to: '2026-12-31' }

// SPEC-029 · Prepare the receipts for Receita Saúde
describe('receipts', () => {
  it('AC-1 · takes the CPF of an individual without its symbols', () => {
    // Act
    const result = validate(fiscalDataSchema, { taxRegime: 'individual', cpf: '390.533.447-05' })

    // Assert
    expect(result).toEqual({ success: true, data: { taxRegime: 'individual', cpf: CPF } })
  })

  it.each([
    [{ taxRegime: 'individual', cpf: '390.533.447-00' }, { cpf: RECEIPT_MESSAGES.cpf }],
    [{ taxRegime: 'individual' }, { cpf: RECEIPT_MESSAGES.cpf }],
    [{ cpf: CPF }, { taxRegime: RECEIPT_MESSAGES.taxRegime }],
  ])('AC-2 · refuses the fiscal data %o', (input, fields) => {
    // Act
    const result = validate(fiscalDataSchema, input)

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it.each([{ cpf: CPF }, {}])('AC-2 · a company keeps no CPF, given %o', (input) => {
    // Act
    const result = validate(fiscalDataSchema, { taxRegime: 'company', ...input })

    // Assert
    expect(result).toEqual({ success: true, data: { taxRegime: 'company', cpf: null } })
  })

  it.each([
    [2026, '2026-12-30', 'O recibo deve ser emitido na data do pagamento. Os de 2026 ainda são aceitos até 28/02/2027.'],
    [2027, '2028-02-29', 'O recibo deve ser emitido na data do pagamento. Os de 2027 ainda são aceitos até 29/02/2028.'],
    [2025, '2026-03-01', 'O recibo deve ser emitido na data do pagamento. Os de 2025 foram aceitos até 28/02/2026.'],
  ])('AC-8 · says until when the receipts of %d are accepted, on %s', (year, today, text) => {
    // Act
    const notice = issuingNotice(year, today)

    // Assert
    expect(notice).toBe(text)
  })

  it.each([
    [{ from: '2026-12-31', to: '2026-12-01' }, { to: BILLING_MESSAGES.period }],
    [{ from: '2026-01-01', to: '2027-01-02' }, { to: BILLING_MESSAGES.period }],
    [{ ...DECEMBER, situation: 'late' }, { situation: RECEIPT_MESSAGES.situation }],
  ])('AC-7 · refuses the query %o', (query, fields) => {
    // Act
    const result = validate(receiptListQuerySchema, query)

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it('AC-11 · when the patient pays, only the CPF of the patient counts', () => {
    // Act
    const result = validate(receiptPayerSchema, { payerId: null, payerCpf: 'x', patientCpf: '390.533.447-05', useForNext: true })

    // Assert
    expect(result).toEqual({ success: true, data: { payerId: null, payerCpf: null, patientCpf: CPF, useForNext: true } })
  })

  it.each([
    [{ payerCpf: '' }, { payerCpf: RECEIPT_MESSAGES.cpf }],
    [{ payerCpf: '111.111.111-11' }, { payerCpf: RECEIPT_MESSAGES.cpf }],
    [{ patientCpf: '1' }, { patientCpf: RECEIPT_MESSAGES.cpf }],
  ])('AC-13 · refuses %o', (change, fields) => {
    // Act
    const result = validate(receiptPayerSchema, { payerId: 'g1', payerCpf: OTHER_CPF, patientCpf: CPF, useForNext: true, ...change })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it.each([
    [false, 1, 'Dos atendimentos seguintes, 1 já tem recibo emitido.'],
    [false, 2, 'Dos atendimentos seguintes, 2 já têm recibo emitido.'],
    [true, 1, 'Este atendimento e 1 dos seguintes já têm recibo emitido.'],
  ])('AC-23 · cancelling a series, this one issued: %s, and %d of the following, says how many', (thisOne, following, text) => {
    // Act
    const message = RECEIPT_MESSAGES.cancelIssuedFollowing(thisOne, following)

    // Assert
    expect(message).toBe(`${text} Cancelar aqui não cancela o recibo: cancele-o também no Receita Saúde.`)
  })

  it.each(['', '   ', 'a'.repeat(256), 'Sessão; avulsa', 'Sessão "avulsa"', 'Sessão\navulsa', 'Sessão 🙂', 'Sessão – avulsa'])('AC-17 · refuses the description %j', (description) => {
    // Act
    const result = validate(receiptFileSchema, { ...DECEMBER, description })

    // Assert
    expect(result).toEqual({ success: false, fields: { description: RECEIPT_MESSAGES.description } })
  })

  it('AC-17 · accepts accents and 255 characters', () => {
    // Act
    const result = validate(receiptFileSchema, { ...DECEMBER, description: 'ã'.repeat(255) })

    // Assert
    expect(result.success).toBe(true)
  })

  it.each([
    [['payer'] as const, 'Lívia Barreto, 23/12/2026: falta o CPF de quem paga.'],
    [['patient'] as const, 'Lívia Barreto, 23/12/2026: falta o CPF do paciente.'],
    [['payer', 'patient'] as const, 'Lívia Barreto, 23/12/2026: faltam o CPF de quem paga e o do paciente.'],
  ])('AC-15 · says what a payment lacks: %o', (missing, text) => {
    // Act
    const line = missingCpfText({ patientName: 'Lívia Barreto', paidOn: '2026-12-23', missing: [...missing] })

    // Assert
    expect(line).toBe(text)
  })
})
