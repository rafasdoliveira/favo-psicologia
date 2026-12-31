import { ConfigService } from '@nestjs/config'
import { remindersEnabled } from './reminders-enabled'

const enabled = (values: Record<string, string>) => remindersEnabled(new ConfigService(values))

describe('remindersEnabled', () => {
  it.each([
    [{}, false],
    [{ REMINDERS_ENABLED: '' }, false],
    [{ REMINDERS_ENABLED: 'false' }, false],
    [{ REMINDERS_ENABLED: 'true' }, true],
  ])('SPEC-031 AC-22 · with %j the reminders are on: %s', (values, expected) => {
    // Act
    const result = enabled(values)

    // Assert
    expect(result).toBe(expected)
  })

  it('SPEC-031 AC-22 · refuses to start with anything else', () => {
    // Act
    const read = () => enabled({ REMINDERS_ENABLED: 'yes' })

    // Assert
    expect(read).toThrow('REMINDERS_ENABLED must be true or false')
  })
})
