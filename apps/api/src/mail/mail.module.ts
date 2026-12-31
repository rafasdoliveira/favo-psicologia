import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MailQueue } from './mail-queue.service'
import { MailService } from './mail.service'
import { MailpitMailService } from './mailpit-mail.service'
import { ResendMailService } from './resend-mail.service'

export function createMailService(config: ConfigService): MailService {
  const driver = config.get<string>('MAIL_DRIVER', 'mailpit')
  const from = config.get<string>('MAIL_FROM', 'nao-responda@favo.local')
  if (driver === 'resend') return new ResendMailService(config.getOrThrow<string>('RESEND_API_KEY'), from)
  if (driver === 'mailpit') return new MailpitMailService(config.get<string>('MAILPIT_URL', 'http://localhost:8025'), from)
  throw new Error(`Unknown MAIL_DRIVER: ${driver}`)
}

@Global()
@Module({
  providers: [{ provide: MailService, useFactory: createMailService, inject: [ConfigService] }, MailQueue],
  exports: [MailService, MailQueue],
})
export class MailModule {}
