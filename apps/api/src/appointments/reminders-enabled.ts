import type { ConfigService } from '@nestjs/config'

/** Off unless the environment turns the reminders on (ADR-030); anything else is a mistake that stops the API from starting. */
export function remindersEnabled(config: ConfigService) {
  const value = config.get<string>('REMINDERS_ENABLED', '') || 'false'
  if (value !== 'true' && value !== 'false') throw new Error('REMINDERS_ENABLED must be true or false')
  return value === 'true'
}
