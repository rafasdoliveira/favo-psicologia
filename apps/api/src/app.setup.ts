import { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

// Shared by main.ts and the e2e tests, so the tests hit the same routes and rules as production
export function configureApp(app: INestApplication) {
  const config = app.get(ConfigService)

  app.setGlobalPrefix('api', { exclude: ['health'] })
  app.enableCors({ origin: parseOrigins(config.get<string>('CORS_ORIGIN', 'http://localhost:5173')) })
  app.enableShutdownHooks()
}

export function parseOrigins(value: string) {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}
