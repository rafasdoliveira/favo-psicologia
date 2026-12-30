import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { wideScreen } from '@/test/wide-screen'
import { AuthLayout } from './AuthLayout'

const SLOGAN = 'Agenda, prontuário e financeiro do consultório em um só lugar.'

describe('SPEC-020 · the pages before signing in', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('AC-15 · on the computer have the brand panel beside the form', () => {
    // Arrange
    wideScreen()

    // Act
    const { container } = render(<AuthLayout title="Entrar">Formulário</AuthLayout>)

    // Assert
    const panel = screen.getByRole('complementary')
    expect(panel).toHaveTextContent(`Favo${SLOGAN}`)
    expect(panel.querySelectorAll('polygon')).toHaveLength(5)
    expect(screen.getByRole('main')).toHaveTextContent(/^EntrarFormulário$/)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
  })

  it('AC-16 · on the phone have the name above the title, without the panel', () => {
    // Act
    render(<AuthLayout title="Entrar">Formulário</AuthLayout>)

    // Assert
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
    expect(screen.queryByText(SLOGAN)).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveTextContent(/^FavoEntrarFormulário$/)
  })
})
