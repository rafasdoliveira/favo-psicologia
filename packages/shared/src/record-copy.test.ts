import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { validate } from './auth.js'
import { DOCUMENT_MESSAGES } from './documents.js'
import { RECORD_COPY_MESSAGES, RECORD_PARTS, recordCopySchema } from './record-copy.js'

const COPY = { id: '3f0c9a52-6f0e-4b69-9a51-0d9f5c1a7e10', requestedBy: 'patient', from: null, to: null, parts: [...RECORD_PARTS] }

describe('SPEC-027 · what a copy of the record needs', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T14:00:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('AC-2 · keeps the parts in the order of the record, once each', () => {
    // Act
    const result = validate(recordCopySchema, { ...COPY, parts: ['notes', 'identification', 'notes'] })

    // Assert
    expect(result).toMatchObject({ success: true, data: { parts: ['identification', 'notes'] } })
  })

  it.each([
    ['AC-3 · without a part', { parts: [] }, { parts: RECORD_COPY_MESSAGES.parts }],
    ['AC-4 · with the end before the start', { from: '2026-12-10', to: '2026-12-09' }, { to: RECORD_COPY_MESSAGES.period }],
    ['AC-4 · up to a date to come', { from: '2026-12-10', to: '2026-12-31' }, { to: RECORD_COPY_MESSAGES.period }],
    ['AC-4 · with half a period', { from: '2026-12-10' }, { to: RECORD_COPY_MESSAGES.period }],
    ['AC-7 · asked for by someone else', { requestedBy: 'other' }, { requestedBy: RECORD_COPY_MESSAGES.requestedBy }],
    ['AC-9 · without a valid id', { id: 'abc' }, { id: DOCUMENT_MESSAGES.reload }],
  ])('%s · is refused', (_, changes, fields) => {
    // Act
    const result = validate(recordCopySchema, { ...COPY, ...changes })

    // Assert
    expect(result).toEqual({ success: false, fields })
  })

  it('AC-4 · accepts a single day, today', () => {
    // Act
    const result = validate(recordCopySchema, { ...COPY, from: '2026-12-30', to: '2026-12-30' })

    // Assert
    expect(result.success).toBe(true)
  })
})
