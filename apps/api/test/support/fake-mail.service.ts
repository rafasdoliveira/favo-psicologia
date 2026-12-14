import { MailMessage, MailService } from '../../src/mail/mail.service'

export class FakeMailService extends MailService {
  readonly sent: MailMessage[] = []
  failing = false

  send(message: MailMessage) {
    if (this.failing) return Promise.reject(new Error('Mail provider unavailable'))
    this.sent.push(message)
    return Promise.resolve()
  }

  to(address: string) {
    return this.sent.filter((message) => message.to === address)
  }

  lastLinkTo(address: string) {
    const last = this.to(address).at(-1)
    const match = last?.text.match(/\/confirm-email\?token=([\w-]+)/)
    if (!match) throw new Error('No confirmation link sent to this address')
    return match[1]
  }
}
