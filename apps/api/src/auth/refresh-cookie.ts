import type { Request, Response } from 'express'

export const REFRESH_COOKIE = 'favo_refresh'

/** HttpOnly so scripts never read it, and limited to the auth routes (ADR-024, SPEC-002 AC-1). */
const OPTIONS = { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/auth' } as const

export function setRefreshCookie(response: Response, token: string, expires: Date) {
  response.cookie(REFRESH_COOKIE, token, { ...OPTIONS, expires })
}

export function clearRefreshCookie(response: Response) {
  response.clearCookie(REFRESH_COOKIE, OPTIONS)
}

export function readRefreshCookie(request: Request) {
  for (const part of (request.headers.cookie ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=')
    if (name !== REFRESH_COOKIE) continue
    try {
      return decodeURIComponent(value.join('='))
    } catch {
      // A malformed cookie is no session, not a server error
      return undefined
    }
  }
  return undefined
}
