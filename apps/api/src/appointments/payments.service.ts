import { ConflictException, Injectable } from '@nestjs/common'
import { isCharged, PAYMENT_MESSAGES } from '@favo/shared'
import type { Appointment, AppointmentChanged, FeeChangeData } from '@favo/shared'
import { PrismaService } from '../prisma/prisma.service'
import { AppointmentsService, followingOf } from './appointments.service'

/** SPEC-007: the fee and the payment of an appointment. Every write is filtered by the account. */
@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentsService,
  ) {}

  /** Changes the fee of one appointment, or of it and the following ones; the paid ones keep theirs (AC-4 to AC-7). */
  async changeFee(accountId: string, id: string, { fee, scope }: FeeChangeData): Promise<AppointmentChanged> {
    const target = await this.appointments.findScheduled(accountId, id)
    const changed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.appointment.updateMany({
        where: { id: target.id, accountId, status: 'scheduled', paidOn: null },
        data: { fee },
      })
      if (count === 0) return 0
      if (scope === 'this' || !target.seriesId) return count
      const following = await tx.appointment.updateMany({
        where: { ...followingOf(target, target.seriesId), paidOn: null },
        data: { fee },
      })
      return count + following.count
    })
    if (changed === 0) {
      // Paid, or cancelled since it was read: the second read tells which
      await this.appointments.findScheduled(accountId, id)
      throw new ConflictException({ message: PAYMENT_MESSAGES.undoToChangeFee })
    }
    return { appointment: await this.appointments.get(accountId, target.id), changed }
  }

  /** Marks as paid, or corrects the date of a payment (AC-9, AC-11 to AC-13). */
  async pay(accountId: string, id: string, paidOn: string): Promise<Appointment> {
    const { count } = await this.prisma.appointment.updateMany({
      where: { id: await this.payableId(accountId, id), accountId, status: 'scheduled', fee: { gt: 0 } },
      data: { paidOn: new Date(`${paidOn}T00:00:00Z`) },
    })
    // Cancelled, or left without a fee, since it was read: reading again answers with the reason
    if (count === 0) await this.payableId(accountId, id)
    return this.appointments.get(accountId, id)
  }

  /** Undoes the payment (AC-10); one not paid stays as it is. */
  async undo(accountId: string, id: string): Promise<Appointment> {
    const target = await this.appointments.findScheduled(accountId, id)
    const { count } = await this.prisma.appointment.updateMany({
      where: { id: target.id, accountId, status: 'scheduled' },
      data: { paidOn: null },
    })
    if (count === 0) await this.appointments.findScheduled(accountId, id)
    return this.appointments.get(accountId, id)
  }

  private async payableId(accountId: string, id: string) {
    const appointment = await this.appointments.findScheduled(accountId, id)
    if (appointment.fee === null) throw new ConflictException({ message: PAYMENT_MESSAGES.feeRequired })
    if (!isCharged(appointment.fee.toFixed(2))) throw new ConflictException({ message: PAYMENT_MESSAGES.notCharged })
    return appointment.id
  }
}
