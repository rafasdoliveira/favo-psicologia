import { senderName } from './html'
import { MAIL_TIMEOUT_MS, MailMessage, MailRefused, MailService } from './mail.service'

/** Local development: Mailpit captures every e-mail and shows it at its web interface (ADR-025). */
export class MailpitMailService extends MailService {
  constructor(
    private readonly baseUrl: string,
    private readonly from: string,
  ) {
    super()
  }

  async send(message: MailMessage) {
    const response = await fetch(`${this.baseUrl}/api/v1/send`, {
      method: 'POST',
      signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: { Email: this.from, Name: senderName(message.fromName) },
        To: [{ Email: message.to }],
        Subject: message.subject,
        Text: message.text,
        HTML: message.html,
      }),
    })
    if (!response.ok) throw new MailRefused('Mailpit', response.status)
  }
}
