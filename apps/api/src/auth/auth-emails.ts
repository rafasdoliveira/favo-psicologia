import { MailMessage } from '../mail/mail.service'

export function confirmationEmail(to: string, link: string): MailMessage {
  return {
    to,
    subject: 'Confirme seu e-mail no Favo',
    text: [
      'Olá!',
      '',
      'Para ativar sua conta no Favo, abra o link abaixo. Ele vale por 24 horas.',
      '',
      link,
      '',
      'Se você não criou uma conta no Favo, ignore este e-mail.',
    ].join('\n'),
    html: `<p>Olá!</p><p>Para ativar sua conta no Favo, abra o link abaixo. Ele vale por 24 horas.</p><p><a href="${link}">Confirmar meu e-mail</a></p><p>Se você não criou uma conta no Favo, ignore este e-mail.</p>`,
  }
}

export function accountExistsEmail(to: string, signInLink: string): MailMessage {
  return {
    to,
    subject: 'Alguém tentou criar uma conta com seu e-mail',
    text: [
      'Olá!',
      '',
      'Alguém tentou criar uma conta no Favo com este e-mail, que já tem uma conta.',
      `Se foi você, é só entrar: ${signInLink}`,
      '',
      'Se não foi você, nada mudou na sua conta e você pode ignorar este e-mail.',
    ].join('\n'),
    html: `<p>Olá!</p><p>Alguém tentou criar uma conta no Favo com este e-mail, que já tem uma conta.</p><p>Se foi você, é só <a href="${signInLink}">entrar</a>.</p><p>Se não foi você, nada mudou na sua conta e você pode ignorar este e-mail.</p>`,
  }
}
