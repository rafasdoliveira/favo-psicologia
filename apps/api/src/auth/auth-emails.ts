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

export function passwordResetEmail(to: string, link: string): MailMessage {
  return {
    to,
    subject: 'Crie uma nova senha no Favo',
    text: [
      'Olá!',
      '',
      'Para criar uma nova senha no Favo, abra o link abaixo. Ele vale por 1 hora.',
      '',
      link,
      '',
      'Se você não pediu uma nova senha, ignore este e-mail: sua senha continua a mesma.',
    ].join('\n'),
    html: `<p>Olá!</p><p>Para criar uma nova senha no Favo, abra o link abaixo. Ele vale por 1 hora.</p><p><a href="${link}">Criar nova senha</a></p><p>Se você não pediu uma nova senha, ignore este e-mail: sua senha continua a mesma.</p>`,
  }
}

export function passwordChangedEmail(to: string, when: Date, forgotLink: string): MailMessage {
  const at = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(when)
  return {
    to,
    subject: 'Sua senha do Favo foi alterada',
    text: [
      'Olá!',
      '',
      `A senha da sua conta no Favo foi alterada em ${at} (horário de Brasília).`,
      '',
      `Se não foi você, crie uma nova senha agora pelo "Esqueci minha senha": ${forgotLink}`,
    ].join('\n'),
    html: `<p>Olá!</p><p>A senha da sua conta no Favo foi alterada em ${at} (horário de Brasília).</p><p>Se não foi você, crie uma nova senha agora pelo <a href="${forgotLink}">Esqueci minha senha</a>.</p>`,
  }
}
