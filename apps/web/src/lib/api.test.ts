import { AUTH_MESSAGES } from '@favo/shared'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { suporteApi } from './api'

describe('requests of the prototype', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('#64 · a network failure has the message for the user, not the one of the browser', async () => {
    // Arrange
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))

    // Act
    const sending = suporteApi.enviar({ assunto: 'Dúvida', mensagem: 'Texto' })

    // Assert
    await expect(sending).rejects.toThrow(AUTH_MESSAGES.unexpected)
  })
})
