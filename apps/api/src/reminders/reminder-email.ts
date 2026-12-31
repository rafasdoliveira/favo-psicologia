import { addDays, formatDateBr, saoPauloParts } from '@favo/shared'
import { whenText } from '../appointments/cancellation-email'
import { escapeHtml } from '../mail/html'
import type { MailMessage } from '../mail/mail.service'

interface Reminder {
  to: string
  /** The first name of who receives it: the only name of a patient or guardian in an e-mail (ADR-030). */
  firstName: string
  professionalName: string
  start: Date
  /** YYYY-MM-DD of when it is sent, in Brasília. */
  today: string
  /** Null when no answer is asked for. */
  answerLink: string | null
  stopLink: string
}

const BUTTON = 'display:inline-block;padding:10px 20px;border-radius:8px;background:#C2375F;color:#ffffff;text-decoration:none'

/** SPEC-031, AC-5 to AC-7: never says that it is about psychology, nor the name of a minor (AC-12). */
export function reminderEmail({ to, firstName, professionalName, start, today, answerLink, stopLink }: Reminder): MailMessage {
  const { date } = saoPauloParts(start)
  const isTomorrow = date === addDays(today, 1)
  const greeting = `Olá, ${firstName}.`
  const isWeekend = [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay())
  // "na quinta-feira", but "no sábado"
  const day = isTomorrow ? 'amanhã, ' : isWeekend ? 'no ' : 'na '
  const sentence = `Você tem um horário com ${professionalName} ${day}${whenText(start)}.`
  return {
    to,
    fromName: `Favo, em nome de ${professionalName}`,
    subject: `Seu horário de ${isTomorrow ? 'amanhã' : formatDateBr(date).slice(0, 5)}`,
    text: [greeting, '', sentence, ...(answerLink ? ['', `Responder: ${answerLink}`] : []), '', `Não quer mais receber? Cancele os lembretes: ${stopLink}`].join('\n'),
    html: [
      `<p>${escapeHtml(greeting)}</p>`,
      `<p>${escapeHtml(sentence)}</p>`,
      answerLink ? `<p><a href="${answerLink}" style="${BUTTON}">Responder</a></p>` : '',
      `<p>Não quer mais receber? <a href="${stopLink}">Cancele os lembretes</a>.</p>`,
    ].join(''),
  }
}
