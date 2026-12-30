export interface MailMessage {
  to: string
  /** Who the inbox says it is from; "Favo" when left out. */
  fromName?: string
  subject: string
  text: string
  html: string
}

/** Sends the system's e-mails; the provider is chosen by MAIL_DRIVER in the mail module (ADR-025). */
export abstract class MailService {
  abstract send(message: MailMessage): Promise<void>
}
