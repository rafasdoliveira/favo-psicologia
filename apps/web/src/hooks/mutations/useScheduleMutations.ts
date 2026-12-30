import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { BlockInput, DeclinedReminderList, ReminderAnswer, ScheduleSettingsData } from '@favo/shared'
import { appointmentKeys, reminderKeys, scheduleSettingsKeys } from '@/hooks/queryKeys'
import { reminderLinksApi, remindersApi, scheduleBlocksApi, scheduleSettingsApi } from '@/lib/schedule-api'

export function useSaveScheduleSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ScheduleSettingsData) => scheduleSettingsApi.save(input),
    onSuccess: (settings) => queryClient.setQueryData(scheduleSettingsKeys.all, settings),
  })
}

export function useCreateBlock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: BlockInput) => scheduleBlocksApi.create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.all }),
  })
}

export function useRemoveBlock() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => scheduleBlocksApi.remove(id),
    // Refused: it was removed in another tab, and what is on the screen is out of date
    onSettled: () => queryClient.invalidateQueries({ queryKey: appointmentKeys.all }),
  })
}

export function useMarkDeclinedSeen() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) => remindersApi.markSeen(ids),
    onSuccess: (_, ids) =>
      queryClient.setQueryData<DeclinedReminderList>(
        reminderKeys.declined,
        (list) => list && { reminders: list.reminders.filter(({ id }) => !ids.includes(id)) },
      ),
  })
}

export function useAnswerReminder(token: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (answer: ReminderAnswer) => reminderLinksApi.answer(token, answer),
    onSuccess: (link) => queryClient.setQueryData(reminderKeys.link(token), link),
  })
}

export function useStopReminders(token: string) {
  return useMutation({ mutationFn: () => reminderLinksApi.stop(token) })
}
