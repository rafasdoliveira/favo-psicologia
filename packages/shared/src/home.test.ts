import { describe, expect, it } from 'vitest'
import { greeting, HOME_MESSAGES, longDateBr, monthName, recentDay } from './home.js'

describe('SPEC-021 · texts of the start page', () => {
  it.each([
    ['04:59', 'Boa noite'],
    ['05:00', 'Bom dia'],
    ['11:59', 'Bom dia'],
    ['12:00', 'Boa tarde'],
    ['17:59', 'Boa tarde'],
    ['18:00', 'Boa noite'],
  ])('AC-1 · at %s greets with "%s"', (time, expected) => {
    // Act
    const result = greeting(time)

    // Assert
    expect(result).toBe(expected)
  })

  it.each([
    ['2026-12-30', 'Quarta, 30 de dezembro'],
    ['2026-03-01', 'Domingo, 1 de março'],
  ])('AC-1 · writes %s as "%s"', (date, expected) => {
    // Act
    const result = longDateBr(date)

    // Assert
    expect(result).toBe(expected)
  })

  it('AC-4 · names the month', () => {
    // Act
    const result = monthName('2026-12-30')

    // Assert
    expect(result).toBe('dezembro')
  })

  it.each([
    ['2026-12-30', 'Hoje'],
    ['2026-12-29', 'Ontem'],
    ['2026-12-28', '28/12'],
  ])('AC-9 · says %s as "%s"', (date, expected) => {
    // Act
    const result = recentDay(date, '2026-12-30')

    // Assert
    expect(result).toBe(expected)
  })

  it.each([
    [HOME_MESSAGES.progress(31, 4), '31 realizados, 4 a realizar'],
    [HOME_MESSAGES.progress(1, 0), '1 realizado, 0 a realizar'],
    [HOME_MESSAGES.paid(27), '27 atendimentos pagos'],
    [HOME_MESSAGES.paid(1), '1 atendimento pago'],
    [HOME_MESSAGES.due(4, 3), '4 atendimentos, 3 pacientes'],
    [HOME_MESSAGES.due(1, 1), '1 atendimento, 1 paciente'],
    [HOME_MESSAGES.incomplete(0), 'Nenhuma anamnese incompleta'],
    [HOME_MESSAGES.incomplete(1), '1 com anamnese incompleta'],
    [HOME_MESSAGES.notes(2), '2 sessões sem evolução'],
    [HOME_MESSAGES.notes(1), '1 sessão sem evolução'],
    [HOME_MESSAGES.notesInMenu(2), '2 evoluções a escrever'],
    [HOME_MESSAGES.dueInMenu(3), '3 pacientes com pagamento pendente'],
    [HOME_MESSAGES.more(3), 'e mais 3'],
  ])('AC-4 to AC-11, AC-20 · "%s"', (text, expected) => {
    // Assert
    expect(text).toBe(expected)
  })
})
