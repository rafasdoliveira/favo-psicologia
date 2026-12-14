import { Logger } from '@nestjs/common'
import { MailMessage, MailService } from './mail.service'

/**
 * Not awaited, so the answer takes the same time whether an e-mail goes out or not (SPEC-001 AC-7, SPEC-003
 * AC-5). A failure of the provider undoes nothing, and its log never names the recipient.
 */
export function sendInBackground(mail: MailService, logger: Logger, message: MailMessage, kind: string) {
  mail.send(message).catch((error: unknown) => {
    logger.error(`Failed to send the ${kind} (${error instanceof Error ? error.name : 'unknown'})`)
  })
}
