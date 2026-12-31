import { focusManager, MutationObserver, onlineManager, QueryObserver, type QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from './api'
import { createQueryClient } from './query-client'

const KEY = ['patients']
const failure = new Error('offline')

// #64 · TanStack Query would wait for the connection by default
describe('createQueryClient', () => {
  let client: QueryClient

  beforeEach(() => {
    client = createQueryClient({ queries: { staleTime: 0, retry: false } })
    client.mount()
  })

  afterEach(() => {
    client.unmount()
    focusManager.setFocused(undefined)
    onlineManager.setOnline(true)
  })

  it.each([
    [404, 1],
    [429, 2],
    [500, 2],
  ])('a reading answered with %i is asked for %i time(s)', async (status, times) => {
    // Arrange
    const read = vi.fn<() => Promise<string>>().mockRejectedValue(new ApiRequestError(status, 'Não deu certo.', { message: 'Não deu certo.' }))
    const app = createQueryClient({ queries: { retryDelay: 0 } })

    // Act
    const reading = app.fetchQuery({ queryKey: KEY, queryFn: read, retry: app.getDefaultOptions().queries?.retry })

    // Assert
    await expect(reading).rejects.toThrow('Não deu certo.')
    expect(read).toHaveBeenCalledTimes(times)
  })

  it('a save without a connection fails at once', async () => {
    // Arrange
    onlineManager.setOnline(false)
    const observer = new MutationObserver(client, { mutationFn: vi.fn<() => Promise<string>>().mockRejectedValue(failure) })

    // Act
    const saving = observer.mutate(undefined)

    // Assert
    await expect(saving).rejects.toBe(failure)
  })

  it('a save that failed without a connection is not sent when it comes back', async () => {
    // Arrange
    onlineManager.setOnline(false)
    const save = vi.fn<() => Promise<string>>().mockRejectedValue(failure)
    void new MutationObserver(client, { mutationFn: save }).mutate(undefined).catch(() => {})
    await new Promise((resolve) => setTimeout(resolve, 20))
    save.mockClear()

    // Act
    onlineManager.setOnline(true)
    await new Promise((resolve) => setTimeout(resolve, 20))

    // Assert
    expect(save).not.toHaveBeenCalled()
  })

  it('what was not read yet fails without a connection', async () => {
    // Arrange
    onlineManager.setOnline(false)
    const observer = new QueryObserver(client, { queryKey: KEY, queryFn: vi.fn<() => Promise<string>>().mockRejectedValue(failure) })

    // Act
    const stop = observer.subscribe(() => {})

    // Assert
    await vi.waitFor(() => expect(observer.getCurrentResult()).toMatchObject({ status: 'error', error: failure }))
    stop()
  })

  it('what did not load is read again when the connection comes back', async () => {
    // Arrange
    onlineManager.setOnline(false)
    const observer = new QueryObserver(client, { queryKey: KEY, queryFn: vi.fn<() => Promise<string>>().mockRejectedValueOnce(failure).mockResolvedValue('read') })
    const stop = observer.subscribe(() => {})
    await vi.waitFor(() => expect(observer.getCurrentResult().isError).toBe(true))

    // Act
    onlineManager.setOnline(true)

    // Assert
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe('read'))
    stop()
  })

  it('what was already read is not read when its screen opens without a connection', async () => {
    // Arrange
    client.setQueryData(KEY, 'read')
    onlineManager.setOnline(false)
    const read = vi.fn<() => Promise<string>>().mockRejectedValue(failure)
    const observer = new QueryObserver(client, { queryKey: KEY, queryFn: read })

    // Act
    const stop = observer.subscribe(() => {})
    await new Promise((resolve) => setTimeout(resolve, 20))

    // Assert
    expect(observer.getCurrentResult()).toMatchObject({ status: 'success', data: 'read' })
    expect(read).not.toHaveBeenCalled()
    stop()
  })

  it('what is on the screen is not read when the window gets the focus without a connection', async () => {
    // Arrange
    client.setQueryData(KEY, 'read')
    onlineManager.setOnline(false)
    const read = vi.fn<() => Promise<string>>().mockRejectedValue(failure)
    const observer = new QueryObserver(client, { queryKey: KEY, queryFn: read })
    const stop = observer.subscribe(() => {})
    read.mockClear()

    // Act
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    await new Promise((resolve) => setTimeout(resolve, 20))

    // Assert
    expect(observer.getCurrentResult()).toMatchObject({ status: 'success', data: 'read' })
    expect(read).not.toHaveBeenCalled()
    stop()
  })
})
