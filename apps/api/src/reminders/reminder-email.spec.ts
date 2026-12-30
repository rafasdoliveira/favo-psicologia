import { reminderEmail } from './reminder-email'

const REMINDER = { to: 'bia@exemplo.com', firstName: 'Beatriz', professionalName: 'Helena Prado', answerLink: null, stopLink: 'https://favo.test/stop' }

// SPEC-031 · Remind the patients by e-mail
describe('reminderEmail', () => {
  it.each([
    ['AC-5', '2026-12-30', '2026-12-31T12:00:00Z', 'Seu horário de amanhã', 'amanhã, quinta-feira, 31/12/2026, às 09:00.'],
    ['AC-6', '2026-12-29', '2026-12-31T12:00:00Z', 'Seu horário de 31/12', 'na quinta-feira, 31/12/2026, às 09:00.'],
    ['AC-6', '2026-12-31', '2027-01-02T12:00:00Z', 'Seu horário de 02/01', 'no sábado, 02/01/2027, às 09:00.'],
    // 23:30 in Brasília is already the next day in UTC
    ['AC-5', '2026-12-30', '2027-01-01T02:30:00Z', 'Seu horário de amanhã', 'amanhã, quinta-feira, 31/12/2026, às 23:30.'],
  ])('%s · sent on %s for %s, says when it is', (_criterion, today, start, subject, when) => {
    // Act
    const message = reminderEmail({ ...REMINDER, today, start: new Date(start) })

    // Assert
    expect(message.subject).toBe(subject)
    expect(message.text).toContain(`Você tem um horário com Helena Prado ${when}`)
  })
})
