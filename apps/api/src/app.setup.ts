import { INestApplication } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestExpressApplication } from '@nestjs/platform-express'
import { HttpErrorFilter } from './common/http-error.filter'

// Shared by main.ts and the e2e tests, so the tests hit the same routes and rules as production
export function configureApp(app: INestApplication) {
  const config = app.get(ConfigService)

  // The default of 100 kB refuses an anamnesis with long answers (SPEC-009); all of them at the limit stay under 1 MB
  ;(app as NestExpressApplication).useBodyParser('json', { limit: '1mb' })
  app.setGlobalPrefix('api', { exclude: ['health'] })
  // credentials: the web app on another origin sends the refresh cookie (SPEC-002)
  app.enableCors({ origin: parseOrigins(config.get<string>('CORS_ORIGIN', 'http://localhost:5173')), credentials: true })
  // Behind a load balancer the client's IP, used by the attempt limits, comes in X-Forwarded-For
  ;(app as NestExpressApplication).set('trust proxy', parseTrustProxy(config.get<string>('TRUST_PROXY', 'false')))
  app.useGlobalFilters(new HttpErrorFilter())
  app.enableShutdownHooks()
}

export function parseOrigins(value: string) {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}

/** `true`, `false` or the number of proxies in front of the API. */
export function parseTrustProxy(value: string) {
  if (/^\d+$/.test(value)) return Number(value)
  return value === 'true'
}
