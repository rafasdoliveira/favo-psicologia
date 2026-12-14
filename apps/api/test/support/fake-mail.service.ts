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

  /** The token of the last link to `path` sent to the address. */
  lastLinkTo(address: string, path = 'confirm-email') {
    const pattern = new RegExp(`/${path}\\?token=([\\w-]+)`)
    const match = this.to(address).findLast((message) => pattern.test(message.text))?.text.match(pattern)
    if (!match) throw new Error(`No ${path} link sent to this address`)
    return match[1]
  }
}
