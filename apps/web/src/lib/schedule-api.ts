import type {
  BlockCreated,
  BlockInput,
  BlockListQuery,
  BlockPreview,
  BlockPreviewData,
  DeclinedReminderList,
  ReminderAnswer,
  ReminderLink,
  ScheduleBlockList,
  ScheduleSettings,
  ScheduleSettingsData,
} from '@favo/shared'
import { authorizedJson, request, searchOf } from './api'

/** The working hours (SPEC-030) and the reminders (SPEC-031). */
export const scheduleSettingsApi = {
  get: () => authorizedJson<ScheduleSettings>('/api/schedule-settings', 'GET'),
  save: (input: ScheduleSettingsData) => authorizedJson<ScheduleSettings>('/api/schedule-settings', 'PUT', input),
}

export const scheduleBlocksApi = {
  list: (query: BlockListQuery) => authorizedJson<ScheduleBlockList>(`/api/schedule-blocks${searchOf(query)}`, 'GET'),
  preview: (block: BlockPreviewData) => authorizedJson<BlockPreview>('/api/schedule-blocks/preview', 'POST', block),
  create: (input: BlockInput) => authorizedJson<BlockCreated>('/api/schedule-blocks', 'POST', input),
  remove: (id: string) => authorizedJson<unknown>(`/api/schedule-blocks/${encodeURIComponent(id)}`, 'DELETE'),
}

export const remindersApi = {
  declined: () => authorizedJson<DeclinedReminderList>('/api/reminders/declined', 'GET'),
  markSeen: (ids: string[]) => authorizedJson<unknown>('/api/reminders/declined/seen', 'POST', { ids }),
}

/** The links of a reminder, for who has no account. */
export const reminderLinksApi = {
  read: (token: string) => request<ReminderLink>('/api/reminder-links/read', { token }),
  answer: (token: string, answer: ReminderAnswer) => request<ReminderLink>('/api/reminder-links/answer', { token, answer }),
  stop: (token: string) => request<unknown>('/api/reminder-links/stop', { token }),
}
