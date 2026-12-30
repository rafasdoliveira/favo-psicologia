import { senderName } from './html'
import { MAIL_TIMEOUT_MS, MailMessage, MailRefused, MailService } from './mail.service'

const RESEND_URL = 'https://api.resend.com/emails'

/** Production: Resend's HTTP API (ADR-025). */
export class ResendMailService extends MailService {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {
    super()
  }

  async send(message: MailMessage) {
    const response = await fetch(RESEND_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(MAIL_TIMEOUT_MS),
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // Quoted: a comma in the name would split the address
        from: `${message.fromName ? `"${senderName(message.fromName)}"` : senderName()} <${this.from}>`,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    })
    if (!response.ok) throw new MailRefused('Resend', response.status)
  }
}
