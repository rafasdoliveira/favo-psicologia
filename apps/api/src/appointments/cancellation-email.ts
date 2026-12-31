import { formatDateBr, saoPauloParts } from '@favo/shared'
import { escapeHtml } from '../mail/html'
import type { MailMessage } from '../mail/mail.service'

interface Notice {
  to: string
  /** The first name of who receives it. */
  firstName: string
  professionalName: string
  starts: Date[]
}

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'America/Sao_Paulo' })

/** "quinta-feira, 31/12/2026, às 09:00" */
export function whenText(start: Date) {
  const { date, time } = saoPauloParts(start)
  return `${weekday.format(start)}, ${formatDateBr(date)}, às ${time}`
}

/** SPEC-030, AC-12: says nothing about psychology, the reason or, for a minor, who the patient is. */
export function cancellationEmail({ to, firstName, professionalName, starts }: Notice): MailMessage {
  const many = starts.length > 1
  const intro = many ? `${professionalName} cancelou estes horários com você:` : `${professionalName} cancelou o seu horário:`
  const closing = 'Para remarcar, fale com quem atende você.'
  const greeting = `Olá, ${firstName}.`
  return {
    to,
    fromName: `Favo, em nome de ${professionalName}`,
    subject: many ? 'Seus horários foram cancelados' : 'Seu horário foi cancelado',
    text: [greeting, '', intro, '', ...starts.map((start) => `- ${whenText(start)}`), '', closing].join('\n'),
    html: `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(intro)}</p><ul>${starts.map((start) => `<li>${whenText(start)}</li>`).join('')}</ul><p>${closing}</p>`,
  }
}
