import { onlineManager, QueryClient, type DefaultOptions } from '@tanstack/react-query'

const isOnline = () => onlineManager.isOnline()

/**
 * Without a connection, TanStack Query waits by default: the screen would stay saving, and the save would be sent when
 * the connection came back, even after the person left without saving. Here it fails at once and is never sent by itself.
 *
 * The client of the app; the tests use the same rules, without the retries.
 */
export function createQueryClient({ queries, mutations }: DefaultOptions = {}) {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60,
        retry: 1,
        networkMode: 'always',
        // What was already read is read again when the connection comes back. Changing a filter or the week still tries:
        // the screens show the data they have next to the failure
        refetchOnMount: isOnline,
        refetchOnWindowFocus: isOnline,
        refetchOnReconnect: true,
        ...queries,
      },
      mutations: { networkMode: 'always', ...mutations },
    },
  })
}
