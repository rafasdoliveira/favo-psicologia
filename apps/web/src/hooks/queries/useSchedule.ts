import { useQuery } from '@tanstack/react-query'
import type { BlockListQuery, BlockPreviewData } from '@favo/shared'
import { reminderKeys, scheduleBlockKeys, scheduleSettingsKeys } from '@/hooks/queryKeys'
import { reminderLinksApi, remindersApi, scheduleBlocksApi, scheduleSettingsApi } from '@/lib/schedule-api'

export function useScheduleSettingsQuery() {
  return useQuery({ queryKey: scheduleSettingsKeys.all, queryFn: () => scheduleSettingsApi.get() })
}

export function useScheduleBlocksQuery(query: BlockListQuery) {
  return useQuery({ queryKey: scheduleBlockKeys.list(query), queryFn: () => scheduleBlocksApi.list(query) })
}

/** The sessions inside a block being filled in; null while it is not valid. */
export function useBlockPreviewQuery(block: BlockPreviewData | null) {
  return useQuery({
    // Another reason changes nothing in the period
    queryKey: scheduleBlockKeys.preview({ ...block, reason: undefined }),
    queryFn: () => scheduleBlocksApi.preview(block!),
    enabled: block !== null,
    staleTime: 0,
    gcTime: 0,
  })
}

/** Who said they are not coming, read again each time the schedule opens. */
export function useDeclinedRemindersQuery() {
  return useQuery({ queryKey: reminderKeys.declined, queryFn: () => remindersApi.declined(), staleTime: 0 })
}

export function useReminderLinkQuery(token: string) {
  return useQuery({ queryKey: reminderKeys.link(token), queryFn: () => reminderLinksApi.read(token), enabled: token !== '' })
}
