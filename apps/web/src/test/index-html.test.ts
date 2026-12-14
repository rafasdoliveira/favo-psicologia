import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')

// The page of the reset link holds the token in its URL; nothing may carry it to another site (SPEC-003)
describe('index.html', () => {
  it('AC-10 · sends no referrer', () => {
    // Assert
    expect(html).toContain('<meta name="referrer" content="no-referrer" />')
  })

  it('AC-10 · loads no external resources', () => {
    // Assert
    expect(html).not.toMatch(/(src|href)="(https?:)?\/\//)
  })
})
