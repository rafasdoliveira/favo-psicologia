import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { addDays, saoPauloInstant, saoPauloParts } from '@favo/shared'
import { ScheduleSettingsService } from '../appointments/schedule-settings.service'
import { newToken } from '../auth/tokens'
import { BackgroundWork } from '../common/background-work'
import { Prisma } from '../generated/prisma/client'
import { MailQueue, PACE_MS } from '../mail/mail-queue.service'
import { MailRefused, MailService } from '../mail/mail.service'
import { RECIPIENT_FIELDS, recipientOf } from '../patients/recipient'
import { PrismaService } from '../prisma/prisma.service'
import { reminderEmail } from './reminder-email'
import { remindersEnabled } from '../appointments/reminders-enabled'

const MINUTE_MS = 60_000
export const CHECK_EVERY_MS = 5 * MINUTE_MS
/** When an e-mail may arrive, in Brasília: from 08:00 to 21:00 (SPEC-031, AC-11). */
const FIRST_TIME = '08:00'
const LAST_TIME = '21:00'
const MAX_ATTEMPTS = 3
/** So that the three attempts outlast a short failure of the provider. */
const RETRY_AFTER_MS = 30 * MINUTE_MS

interface Due {
  id: string
  startsAt: Date
  /** The reminder refused before, if any. */
  reminderId: string | null
  attempts: number | null
}

/** SPEC-031 and ADR-030: sends the reminders from inside the API, each one once, whatever the number of instances. */
@Injectable()
export class ReminderSender implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ReminderSender.name)
  private readonly background = new BackgroundWork(this.logger)
  private readonly appUrl: string
  private readonly enabled: boolean
  private timer?: NodeJS.Timeout
  private running = false
  private stopping = false

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly queue: MailQueue,
    private readonly settings: ScheduleSettingsService,
    config: ConfigService,
  ) {
    this.appUrl = config.get<string>('APP_URL', 'http://localhost:5173')
    this.enabled = remindersEnabled(config)
  }

  onApplicationBootstrap() {
    if (!this.enabled) return
    this.check()
    this.timer = setInterval(() => this.check(), CHECK_EVERY_MS)
  }

  /** Waits only for the one being sent: the others are still due when the API starts again. */
  onModuleDestroy() {
    this.stopping = true
    clearInterval(this.timer)
    return this.background.whenIdle()
  }

  /** Sends what is due, by the clock at the moment of each one: with many, the check may go past the last time. */
  async send(clock = () => new Date()) {
    if (!canSend(clock())) return
    for (const { id } of await this.due(clock())) {
      if (this.stopping || !canSend(clock())) return
      let tried = true
      try {
        tried = await this.sendOne(id, clock())
      } catch (error) {
        // Only the name: the message may carry the address
        this.logger.error(`Failed to send a reminder (${error instanceof Error ? error.name : 'unknown'})`)
      }
      if (tried) await this.queue.pause(PACE_MS)
    }
  }

  private check() {
    // One still going, on a slow provider, is not joined by another
    if (this.running) return
    this.running = true
    this.background.run('check the reminders', () => this.send().finally(() => (this.running = false)))
  }

  /** The sessions from tomorrow to the last day each account reminds of, not reminded of for the time they have now. */
  private due(now: Date, id?: string) {
    const { date: today } = saoPauloParts(now)
    const startOf = (days: number) => saoPauloInstant(addDays(today, days), '00:00')
    return this.prisma.$queryRaw<Due[]>`
      SELECT a.id, a.starts_at AS "startsAt", r.id AS "reminderId", r.attempts
      FROM appointments a
      JOIN accounts c ON c.id = a.account_id AND c.active AND c.sees_patients
      JOIN schedule_settings s ON s.account_id = a.account_id AND s.reminders_enabled
      JOIN patients p ON p.id = a.patient_id AND p.reminders_accepted_at IS NOT NULL
      LEFT JOIN reminders r ON r.appointment_id = a.id AND r.starts_at = a.starts_at
      WHERE a.status = 'scheduled'
        AND a.starts_at >= ${startOf(1)}
        AND a.starts_at < CASE WHEN s.reminder_days_before = 1 THEN ${startOf(2)}::timestamptz ELSE ${startOf(3)}::timestamptz END
        AND (r.id IS NULL OR (r.sent_at IS NULL AND r.attempts < ${MAX_ATTEMPTS} AND r.failed_at <= ${new Date(now.getTime() - RETRY_AFTER_MS)}))
        ${id ? Prisma.sql`AND a.id = ${id}::uuid` : Prisma.empty}
      ORDER BY a.starts_at, a.id`
  }

  /** False when there was nothing to send any more. */
  private async sendOne(id: string, now: Date) {
    // Asked again: since the list was made, the session, the patient, the account or its settings may have changed
    const [due] = await this.due(now, id)
    if (!due) return false
    const { startsAt, reminderId, attempts } = due
    const { accountId, patient } = await this.prisma.appointment.findUniqueOrThrow({
      where: { id },
      select: { accountId: true, patient: { select: RECIPIENT_FIELDS } },
    })
    const recipient = recipientOf(patient, saoPauloParts(startsAt).date)
    if (!recipient) return false
    const { reminders, professionalName } = await this.settings.get(accountId)
    const { token, tokenHash } = newToken()
    const claimed = await this.claim({ appointmentId: id, accountId, startsAt, tokenHash }, reminderId, attempts)
    if (!claimed) return false
    const message = reminderEmail({
      to: recipient.email,
      firstName: recipient.firstName,
      professionalName,
      start: startsAt,
      today: saoPauloParts(now).date,
      answerLink: reminders.asksAnswer ? `${this.appUrl}/answer?token=${token}` : null,
      stopLink: `${this.appUrl}/stop-reminders?token=${token}`,
    })
    try {
      await this.mail.send(message)
    } catch (error) {
      // Without an answer, it may have gone out: it stays claimed and is never tried again
      if (error instanceof MailRefused) await this.prisma.reminder.update({ where: { tokenHash }, data: { failedAt: now } })
      throw error
    }
    await this.prisma.reminder.update({ where: { tokenHash }, data: { sentAt: now } })
    return true
  }

  /**
   * Only one instance gets the reminder of a time of a session: the unique index refuses the second row, and the
   * number of attempts the second retry. One claimed and interrupted stays without `sentAt` and `failedAt`, and is
   * never tried again, since nobody knows if it went out.
   */
  private async claim(reminder: { appointmentId: string; accountId: string; startsAt: Date; tokenHash: string }, reminderId: string | null, attempts: number | null) {
    const { count } =
      reminderId === null
        ? await this.prisma.reminder.createMany({ data: [reminder], skipDuplicates: true })
        : await this.prisma.reminder.updateMany({
            where: { id: reminderId, startsAt: reminder.startsAt, attempts: attempts ?? 0, sentAt: null, failedAt: { not: null } },
            data: { tokenHash: reminder.tokenHash, failedAt: null, attempts: { increment: 1 } },
          })
    return count === 1
  }
}

function canSend(now: Date) {
  const { time } = saoPauloParts(now)
  return time >= FIRST_TIME && time < LAST_TIME
}
