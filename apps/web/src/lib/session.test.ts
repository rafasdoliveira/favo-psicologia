import type { SessionResponse } from '@favo/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, authApi, authorizedFetch, refreshSession, SESSION_EXPIRED_EVENT, session } from './api'

const sessionResponse = (accessToken: string): SessionResponse => ({
  accessToken,
  expiresIn: 900,
  user: { id: 'u1', name: 'Ana Souza', email: 'ana.souza@exemplo.com', platformAdmin: false, account: { id: 'a1', name: 'Ana Souza', features: { seesPatients: true, subletsRooms: false } } },
})

function respond(status: number, body: unknown = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('session of the API client', () => {
  let fetchMock: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchMock = vi.spyOn(globalThis, 'fetch')
    session.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    session.clear()
  })

  it('AC-3 · keeps the access token only in memory', async () => {
    // Arrange
    vi.spyOn(authApi, 'refresh').mockResolvedValue(sessionResponse('token-acesso'))

    // Act
    await refreshSession()

    // Assert
    expect(session.get()).toBe('token-acesso')
    expect(JSON.stringify({ ...localStorage })).not.toContain('token-acesso')
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('token-acesso')
    expect(document.cookie).not.toContain('token-acesso')
  })

  it('AC-4 · on a 401 refreshes once and repeats the request with the new access token', async () => {
    // Arrange
    session.set('token-velho')
    vi.spyOn(authApi, 'refresh').mockResolvedValue(sessionResponse('token-novo'))
    fetchMock.mockResolvedValueOnce(respond(401)).mockResolvedValueOnce(respond(200, { ok: true }))

    // Act
    const response = await authorizedFetch('/api/pacientes')

    // Assert
    expect(response.status).toBe(200)
    expect(authApi.refresh).toHaveBeenCalledTimes(1)
    const retried = fetchMock.mock.calls[1][1] as RequestInit
    expect(retried.headers).toMatchObject({ Authorization: 'Bearer token-novo' })
  })

  it('AC-4 · makes a single refresh for requests that fail together', async () => {
    // Arrange
    session.set('token-velho')
    vi.spyOn(authApi, 'refresh').mockResolvedValue(sessionResponse('token-novo'))
    fetchMock.mockImplementation((_url: unknown, init?: RequestInit) =>
      Promise.resolve(respond(new Headers(init?.headers).get('Authorization') === 'Bearer token-novo' ? 200 : 401)),
    )

    // Act
    await Promise.all([authorizedFetch('/api/a'), authorizedFetch('/api/b'), authorizedFetch('/api/c')])

    // Assert
    expect(authApi.refresh).toHaveBeenCalledTimes(1)
  })

  it('AC-7 · announces that the session ended when the refresh is refused', async () => {
    // Arrange
    session.set('token-velho')
    vi.spyOn(authApi, 'refresh').mockRejectedValue(
      new ApiRequestError(401, 'Sua sessão expirou. Entre novamente.', { message: 'x', reason: 'session-expired' }),
    )
    fetchMock.mockResolvedValue(respond(401))
    const ended = vi.fn<() => void>()
    window.addEventListener(SESSION_EXPIRED_EVENT, ended)

    // Act
    await authorizedFetch('/api/pacientes')

    // Assert
    expect(ended).toHaveBeenCalledTimes(1)
    expect(session.get()).toBeNull()
    window.removeEventListener(SESSION_EXPIRED_EVENT, ended)
  })
})
