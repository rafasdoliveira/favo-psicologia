import { AUTH_MESSAGES, RECEIPT_MESSAGES } from '@favo/shared'
import type { FiscalData } from '@favo/shared'
import { fireEvent, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '@/lib/api'
import { fiscalDataApi } from '@/lib/receipts-api'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { FiscalDataForm } from './FiscalDataForm'

const NOT_SAID: FiscalData = { taxRegime: null, cpf: null }
// Made up, with valid check digits
const CPF = '529.982.247-25'
const INDIVIDUAL: FiscalData = { taxRegime: 'individual', cpf: '52998224725' }

async function open(data: FiscalData) {
  vi.spyOn(fiscalDataApi, 'get').mockResolvedValue(data)
  const view = renderAt('/account', '/account', <FiscalDataForm />)
  await screen.findByLabelText('Como você atende')
  return view
}

const typeCpf = (value: string) => fireEvent.change(screen.getByLabelText('Seu CPF'), { target: { value } })

// SPEC-029 · Prepare the receipts for Receita Saúde
describe('FiscalDataForm', () => {
  afterEach(() => vi.restoreAllMocks())

  it('AC-1 · saves how she attends and her CPF', async () => {
    // Arrange
    const save = vi.spyOn(fiscalDataApi, 'save').mockResolvedValue(INDIVIDUAL)
    const { user } = await open(NOT_SAID)
    await choose(user, 'Como você atende', 'Pessoa física (CPF)')
    typeCpf(CPF)

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados fiscais' }))

    // Assert
    expect(await findToast(RECEIPT_MESSAGES.fiscalDataSaved)).toBeInTheDocument()
    expect(save).toHaveBeenCalledWith({ taxRegime: 'individual', cpf: '52998224725' })
    expect(screen.getByText('Usados só para gerar os recibos do Receita Saúde.')).toBeInTheDocument()
  })

  it('AC-2 · a CPF that is not valid is not saved', async () => {
    // Arrange
    const save = vi.spyOn(fiscalDataApi, 'save')
    const { user } = await open(INDIVIDUAL)
    typeCpf('123')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados fiscais' }))

    // Assert
    expect(screen.getByLabelText('Seu CPF')).toHaveAccessibleDescription(RECEIPT_MESSAGES.cpf)
    expect(save).not.toHaveBeenCalled()
  })

  it('AC-2 · a company is not asked for the CPF', async () => {
    // Arrange
    const save = vi.spyOn(fiscalDataApi, 'save').mockResolvedValue({ taxRegime: 'company', cpf: null })
    const { user } = await open(INDIVIDUAL)
    await choose(user, 'Como você atende', 'Empresa (CNPJ)')
    const field = screen.queryByLabelText('Seu CPF')

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados fiscais' }))

    // Assert
    expect(field).not.toBeInTheDocument()
    expect(save).toHaveBeenCalledWith({ taxRegime: 'company', cpf: null })
  })

  it('AC-1 · without choosing how she attends, the field says so', async () => {
    // Arrange
    const { user } = await open(NOT_SAID)

    // Act
    await user.click(screen.getByRole('button', { name: 'Salvar dados fiscais' }))

    // Assert
    expect(screen.getByLabelText('Como você atende')).toHaveAccessibleDescription(RECEIPT_MESSAGES.taxRegime)
  })

  it('AC-1 · a failure to load offers to try again', async () => {
    // Arrange
    vi.spyOn(fiscalDataApi, 'get').mockRejectedValue(new ApiRequestError(500, 'Internal', { message: 'Internal' }))

    // Act
    renderAt('/account', '/account', <FiscalDataForm />)

    // Assert
    expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })
})
