export interface MailMessage {
  to: string
  /** Who the inbox says it is from; "Favo" when left out. */
  fromName?: string
  subject: string
  text: string
  html: string
}

/** A provider that does not answer would hold every e-mail after it. */
export const MAIL_TIMEOUT_MS = 15_000

/** The provider answered and did not take the e-mail: it did not go out. Any other failure leaves it unknown (ADR-030). */
export class MailRefused extends Error {
  constructor(
    provider: string,
    readonly status: number,
  ) {
    super(`${provider} answered ${status}`)
    this.name = 'MailRefused'
  }
}

/** Sends the system's e-mails; the provider is chosen by MAIL_DRIVER in the mail module (ADR-025). */
export abstract class MailService {
  abstract send(message: MailMessage): Promise<void>
}
