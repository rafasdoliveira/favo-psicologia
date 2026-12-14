import { MailMessage, MailService } from './mail.service'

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
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: `Favo <${this.from}>`,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
    })
    if (!response.ok) throw new Error(`Resend answered ${response.status}`)
  }
}
