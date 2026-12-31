import { Injectable } from '@nestjs/common'
import { DEFAULT_SCHEDULE_SETTINGS } from '@favo/shared'
import { ConfigService } from '@nestjs/config'
import type { ReminderDays, ScheduleSettings, ScheduleSettingsData, WorkingDay } from '@favo/shared'
import { remindersEnabled } from './reminders-enabled'
import { PrismaService } from '../prisma/prisma.service'

/** SPEC-030 and SPEC-031: the working hours and the reminders of an account. */
@Injectable()
export class ScheduleSettingsService {
  private readonly remindersAvailable: boolean

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.remindersAvailable = remindersEnabled(config)
  }

  async get(accountId: string): Promise<ScheduleSettings> {
    const stored = await this.prisma.scheduleSettings.findUnique({ where: { accountId } })
    const settings = stored
      ? {
          workingHours: stored.workingHours as unknown as WorkingDay[],
          reminders: { enabled: stored.remindersEnabled, daysBefore: stored.reminderDaysBefore as ReminderDays, asksAnswer: stored.reminderAsksAnswer },
        }
      : DEFAULT_SCHEDULE_SETTINGS
    return { ...settings, professionalName: await this.professionalName(accountId), remindersAvailable: this.remindersAvailable }
  }

  async save(accountId: string, { workingHours, reminders }: ScheduleSettingsData): Promise<ScheduleSettings> {
    const data = {
      workingHours: [...workingHours].sort((a, b) => a.weekday - b.weekday),
      remindersEnabled: reminders.enabled,
      reminderDaysBefore: reminders.daysBefore,
      reminderAsksAnswer: reminders.asksAnswer,
    }
    await this.prisma.scheduleSettings.upsert({ where: { accountId }, create: { accountId, ...data }, update: data })
    return this.get(accountId)
  }

  /** Who the e-mails to the patients say the session is with: the owner, since an appointment does not say who attends. */
  async professionalName(accountId: string) {
    const { user } = await this.prisma.membership.findFirstOrThrow({
      where: { accountId, role: 'owner' },
      orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
      select: { user: { select: { name: true } } },
    })
    return user.name
  }
}
