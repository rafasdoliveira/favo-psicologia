import { ConflictException, Injectable } from '@nestjs/common'
import { APPOINTMENT_MESSAGES, MISSED_MESSAGES, PAYMENT_MESSAGES, PROGRESS_NOTE_MESSAGES } from '@favo/shared'
import type { Appointment, MissedData } from '@favo/shared'
import type { AuthContext } from '../auth/access-token.guard'
import { PrismaService } from '../prisma/prisma.service'
import { AppointmentsService } from './appointments.service'
import { lockAppointment } from './lock-appointment'

/** SPEC-025: the sessions a patient missed, charged or not as she decides. Every write is filtered by the account. */
@Injectable()
export class MissedSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentsService,
  ) {}

  /** Without a charge the fee becomes zero, which the finances already leave out (AC-11, AC-12). */
  async mark(auth: AuthContext, id: string, { notified, charge }: MissedData): Promise<Appointment> {
    const { accountId } = auth
    const target = await this.findMissable(accountId, id, charge)
    const { count } = await this.prisma.$transaction(async (tx) => {
      await lockAppointment(tx, accountId, target.id)
      return tx.appointment.updateMany({
        where: {
          id: target.id,
          accountId,
          status: 'scheduled',
          missed: null,
          progressNote: null,
          fee: target.fee,
          ...(charge ? {} : { paidOn: null }),
        },
        data: {
          missed: notified ? 'notified' : 'unnotified',
          feeBeforeMissed: target.fee,
          ...(charge ? {} : { fee: 0 }),
          revision: { increment: 1 },
        },
      })
    })
    if (count === 0) {
      // Changed since it was read: reading again answers with the reason
      await this.findMissable(accountId, id, charge)
      throw new ConflictException({ message: APPOINTMENT_MESSAGES.outdated })
    }
    return this.appointments.get(auth, id)
  }

  /** The session is as it was, unless she gave it another fee meanwhile (AC-13); one not missed stays as it is. */
  async undo(auth: AuthContext, id: string): Promise<Appointment> {
    const { accountId } = auth
    const target = await this.appointments.findScheduled(accountId, id)
    if (target.missed) {
      await this.prisma.appointment.updateMany({
        where: { id: target.id, accountId, status: 'scheduled', missed: { not: null } },
        data: {
          missed: null,
          feeBeforeMissed: null,
          ...(target.fee?.isZero() ? { fee: target.feeBeforeMissed } : {}),
          revision: { increment: 1 },
        },
      })
    }
    return this.appointments.get(auth, id)
  }

  /** The session, or the 404 or 409 that says why it cannot be missed (AC-14). */
  private async findMissable(accountId: string, id: string, charge: boolean) {
    const session = await this.appointments.findScheduled(accountId, id)
    const refusal = refusalOf(session, charge)
    if (refusal) throw new ConflictException({ message: refusal })
    return session
  }
}

function refusalOf(session: Awaited<ReturnType<AppointmentsService['findScheduled']>>, charge: boolean) {
  if (session.missed) return MISSED_MESSAGES.undoFirst
  if (session.startsAt > new Date()) return MISSED_MESSAGES.notStarted
  if (session.progressNote) return PROGRESS_NOTE_MESSAGES.appointmentTaken
  return !charge && session.paidOn ? PAYMENT_MESSAGES.undoToChangeFee : null
}
