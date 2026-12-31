import { AUTH_MESSAGES } from '@favo/shared'
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { platformUsageApi } from '@/lib/api'
import { FAILURES } from '@/pages/schedule/test-support'
import { renderAt } from '@/test/render'
import { AdminRoutes } from './AdminRoutes'
import { USAGE } from './fixtures'

const open = () => renderAt('/admin/usage', '*', <AdminRoutes />)

// SPEC-016 · See the usage numbers of the platform
describe('UsagePage', () => {
  beforeEach(() => {
    vi.spyOn(platformUsageApi, 'get').mockResolvedValue(USAGE)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('AC-1, SPEC-022 AC-26 · shows the number of accounts and of active ones', async () => {
    // Act
    open()

    // Assert
    await screen.findByText('Contas ativas')
    expect(screen.getAllByRole('term').map((term) => term.textContent)).toEqual(['Contas', 'Contas ativas'])
    expect(screen.getAllByRole('definition').map((value) => value.textContent)).toEqual(['12', 'criadas na plataforma', '9', '3 desativadas'])
  })

  it.each([
    [12, 'nenhuma desativada'],
    [11, '1 desativada'],
  ])('SPEC-022 AC-26 · with %i of 12 active, says "%s"', async (activeAccounts, detail) => {
    // Arrange
    vi.mocked(platformUsageApi.get).mockResolvedValue({ ...USAGE, activeAccounts })

    // Act
    open()

    // Assert
    expect(await screen.findByText(detail)).toBeInTheDocument()
  })

  it('AC-2 · shows the appointments of the last 12 months in a table, the current one first', async () => {
    // Act
    open()

    // Assert
    const table = await screen.findByRole('table', { name: 'Atendimentos por mês' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(12)
    expect(rows[0]).toHaveTextContent(/^dezembro de 2026/)
    expect(rows[1]).toHaveTextContent(/^novembro de 20261\.201$/)
    expect(rows[11]).toHaveTextContent(/^janeiro de 20261\.211$/)
  })

  it('AC-3 · marks the current month "até agora"', async () => {
    // Act
    open()

    // Assert
    const table = await screen.findByRole('table', { name: 'Atendimentos por mês' })
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent(/^dezembro de 2026 \(até agora\)1\.200$/)
  })

  it('AC-5 · a month without appointments shows 0', async () => {
    // Act
    open()

    // Assert
    const table = await screen.findByRole('table', { name: 'Atendimentos por mês' })
    expect(within(table).getAllByRole('row')[4]).toHaveTextContent(/^setembro de 20260$/)
  })

  it.each(FAILURES)('AC-8 · %s shows the message with the way to try again', async (_, failure) => {
    // Arrange
    vi.mocked(platformUsageApi.get).mockRejectedValueOnce(failure)
    const { user } = open()
    await screen.findByText(AUTH_MESSAGES.unexpected)

    // Act
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    // Assert
    expect(await screen.findByRole('table', { name: 'Atendimentos por mês' })).toBeInTheDocument()
    expect(screen.queryByText(AUTH_MESSAGES.unexpected)).not.toBeInTheDocument()
  })

  it('AC-8 · no total takes the place of what did not load', async () => {
    // Arrange
    vi.mocked(platformUsageApi.get).mockRejectedValue(FAILURES[0][1])

    // Act
    open()

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.queryByText('Contas ativas')).not.toBeInTheDocument()
  })
})
