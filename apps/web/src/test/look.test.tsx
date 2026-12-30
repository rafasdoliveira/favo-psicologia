import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button, Input } from '@/components/ui/index'
import { Select } from '@/components/ui/select'

const SOURCE = resolve(__dirname, '..')

// jsdom has no layout: the classes are checked here, and how each page looks, by eye (SPEC-020, risks)
describe('SPEC-020 · the look', () => {
  it('AC-3 · buttons and fields are 46 px high, with a text of 16 px', () => {
    // Act
    render(
      <>
        <Button>Salvar</Button>
        <Input aria-label="Nome" />
        <Select id="type" aria-label="Tipo" value="a" onChange={() => {}} options={[{ value: 'a', label: 'A' }]} />
      </>,
    )

    // Assert
    for (const control of [screen.getByRole('button'), screen.getByRole('textbox'), screen.getByRole('combobox')]) {
      expect(control).toHaveClass('h-[2.875rem]', 'text-base')
    }
  })

  it('AC-3 · a small button is 36 px high', () => {
    // Act
    render(<Button size="sm">Editar</Button>)

    // Assert
    expect(screen.getByRole('button')).toHaveClass('h-9')
  })

  it('AC-4 · every page title has the same look', () => {
    // Act
    const titles = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
      .flatMap((file) => [...readFileSync(join(SOURCE, file), 'utf8').matchAll(/<h1[^>]*>/g)].map(([tag]) => ({ file, tag })))

    // Assert
    expect(titles.length).toBeGreaterThan(10)
    expect(titles.filter(({ tag }) => !tag.includes('page-title'))).toEqual([])
  })

  it('AC-19 · the toasts stay above the menu of the phone, until the width of the side menu', () => {
    // Act
    const css = readFileSync(join(SOURCE, 'index.css'), 'utf8')

    // Assert
    expect(css).toMatch(/@media \(max-width: 1023px\) \{\s*:root \{ --toast-bottom: 5rem; \}/)
  })
})
