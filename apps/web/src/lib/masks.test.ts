import { describe, expect, it } from 'vitest'
import { applyMask } from './masks'

describe('applyMask', () => {
  it.each([
    ['', ''],
    ['1', '(1'],
    ['11', '(11'],
    ['119', '(11) 9'],
    ['1134567', '(11) 3456-7'],
    ['1134567890', '(11) 3456-7890'],
    ['11912345678', '(11) 91234-5678'],
    ['(11) 91234-5678', '(11) 91234-5678'],
    ['11 abc 9', '(11) 9'],
    ['(', ''],
  ])('phone · %j becomes %j', (typed, shown) => {
    // Act
    const result = applyMask('phone', typed)

    // Assert
    expect(result).toBe(shown)
  })

  it.each(['+55 11 91234-5678', '5511912345678'])('phone · %j loses the country code', (pasted) => {
    // Act
    const result = applyMask('phone', pasted)

    // Assert
    expect(result).toBe('(11) 91234-5678')
  })

  it('phone · the area code 55 is not taken for the country code', () => {
    // Act
    const result = applyMask('phone', '55991234567')

    // Assert
    expect(result).toBe('(55) 99123-4567')
  })

  it.each([
    ['529', '529'],
    ['5299', '529.9'],
    ['5299822', '529.982.2'],
    ['5299822472', '529.982.247-2'],
    ['52998224725', '529.982.247-25'],
  ])('cpf · %j becomes %j', (typed, shown) => {
    // Act
    const result = applyMask('cpf', typed)

    // Assert
    expect(result).toBe(shown)
  })

  it.each([
    ['04000', '04000'],
    ['040000', '04000-0'],
    ['04000000', '04000-000'],
    ['04000-000', '04000-000'],
  ])('zipCode · %j becomes %j', (typed, shown) => {
    // Act
    const result = applyMask('zipCode', typed)

    // Assert
    expect(result).toBe(shown)
  })

  it.each([
    ['', ''],
    ['0', '0'],
    ['01', '01'],
    ['010', '01/0'],
    ['01032026', '01/03/2026'],
    ['01/03/2026', '01/03/2026'],
    ['1/', '01/'],
    ['01/3/', '01/03/'],
    ['01/0/2026', '01/0/2026'],
    ['1/3/2026', '1/3/2026'],
    ['2026-03-01', '01/03/2026'],
    ['01.03.2026', '01/03/2026'],
    ['abc', ''],
    ['/', ''],
  ])('date · %j becomes %j', (typed, shown) => {
    // Act
    const result = applyMask('date', typed)

    // Assert
    expect(result).toBe(shown)
  })
})
