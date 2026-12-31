import { describe, expect, it } from 'vitest'
import { formatTaxDocument, isValidTaxDocument, taxDocumentKey } from './tax-document.js'

describe('CPF or CNPJ (SPEC-032)', () => {
  it.each([
    ['a CPF', '529.982.247-25', '52998224725'],
    ['a CNPJ', '11.222.333/0001-81', '11222333000181'],
    ['a CNPJ with letters', '12.ABC.345/01DE-35', '12ABC34501DE35'],
    ['a CNPJ with small letters', '12.abc.345/01de-35', '12ABC34501DE35'],
  ])('AC-6 · %s is valid and kept without symbols', (_, typed, key) => {
    // Act
    const stored = taxDocumentKey(typed)

    // Assert
    expect(stored).toBe(key)
    expect(isValidTaxDocument(stored)).toBe(true)
  })

  it.each([
    ['empty', ''],
    ['a CPF with a wrong digit', '52998224726'],
    ['a CNPJ with a wrong digit', '11222333000182'],
    ['a CNPJ with letters and a wrong digit', '12ABC34501DE36'],
    ['a CNPJ with a letter in the check digits', '12ABC34501DE3A'],
    ['digits all equal', '11111111111'],
    ['digits all equal in a CNPJ', '00000000000000'],
    ['too short', '1234'],
  ])('AC-5 · refuses %s', (_, key) => {
    // Act
    const valid = isValidTaxDocument(key)

    // Assert
    expect(valid).toBe(false)
  })

  it.each([
    ['52998224725', '529.982.247-25'],
    ['12ABC34501DE35', '12.ABC.345/01DE-35'],
  ])('AC-18 · shows %s with its symbols', (key, shown) => {
    // Act
    const text = formatTaxDocument(key)

    // Assert
    expect(text).toBe(shown)
  })
})
