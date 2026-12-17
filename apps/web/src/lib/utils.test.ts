import { describe, it, expect } from 'vitest'
import { cn } from './utils'

// ── cn ────────────────────────────────────────────────────────────────────────

describe('cn', () => {
  it('concatena classes simples', () => {
    expect(cn('foo', 'bar')).toBe('foo bar')
  })

  it('ignora valores falsy', () => {
    expect(cn('base', false && 'skip', undefined, null, '', 'keep')).toBe('base keep')
  })

  it('deduplica classes tailwind conflitantes (last-wins)', () => {
    expect(cn('text-red-500', 'text-blue-500')).toBe('text-blue-500')
  })

  it('retorna string vazia sem argumentos', () => {
    expect(cn()).toBe('')
  })
})
