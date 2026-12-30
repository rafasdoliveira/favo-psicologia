import { AUTH_MESSAGES, RECEIPT_MESSAGES } from '@favo/shared'
import type { FiscalData } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiRequestError, billingApi, patientsApi } from '@/lib/api'
import { fiscalDataApi, receiptsApi } from '@/lib/receipts-api'
import * as files from '@/lib/save-file'
import { PATIENTS } from '@/pages/schedule/fixtures'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { FinancesRoutes } from './FinancesRoutes'
import { billingList, DECEMBER } from './fixtures'
import { FILE, NO_RECEIPTS, PAYER_OPTIONS, PREVIEW, receiptList } from './receipt-fixtures'

const RECEIPTS = '/finances?tab=receipts&month=2026-12'
// Made up, with valid check digits
const CARLA_CPF = '529.982.247-25'
const JOAO_CPF = '111.444.777-35'
const INDIVIDUAL: FiscalData = { taxRegime: 'individual', cpf: '52998224725' }
const OFFLINE = new ApiRequestError(0, AUTH_MESSAGES.unexpected, { message: AUTH_MESSAGES.unexpected })
const FAILURES = [
  ['a network failure', OFFLINE],
  ['a 500', new ApiRequestError(500, 'Internal', { message: 'Internal' })],
] as const

function open(path = RECEIPTS) {
  return renderAt(path, '/*', <FinancesRoutes />)
}

async function openDialog(button: string) {
  const { user } = open()
  await user.click(await screen.findByRole('button', { name: button }))
  return { user, dialog: within(await screen.findByRole('dialog')) }
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

function refused(status: number, message: string, fields?: Record<string, string>) {
  return new ApiRequestError(status, message, { message, fields })
}

/** The amount and the number of payments of a card. */
function total(label: string) {
  return screen.getByText(label, { selector: 'dt' }).parentElement
}

// SPEC-029 · Prepare the receipts for Receita Saúde
describe('Receipts', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T15:00:00Z'), shouldAdvanceTime: true })
    vi.spyOn(patientsApi, 'list').mockResolvedValue(PATIENTS)
    vi.spyOn(billingApi, 'summary').mockResolvedValue(DECEMBER)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
    vi.spyOn(fiscalDataApi, 'get').mockResolvedValue(INDIVIDUAL)
    vi.spyOn(receiptsApi, 'list').mockResolvedValue(receiptList())
    vi.spyOn(receiptsApi, 'payer').mockResolvedValue(PAYER_OPTIONS)
    vi.spyOn(receiptsApi, 'preview').mockResolvedValue(PREVIEW)
    vi.spyOn(receiptsApi, 'file').mockResolvedValue(FILE)
    vi.spyOn(files, 'saveFile').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('list', () => {
    it('AC-3 · who attends through a company has no tab, and the address of the tab shows the appointments', async () => {
      // Arrange
      vi.spyOn(fiscalDataApi, 'get').mockResolvedValue({ taxRegime: 'company', cpf: null })

      // Act
      open()

      // Assert
      expect(await screen.findByText('4 atendimentos')).toBeInTheDocument()
      expect(screen.queryByRole('tab')).not.toBeInTheDocument()
      expect(receiptsApi.list).not.toHaveBeenCalled()
    })

    it('AC-4 · the tab shows the payments of the month, with who paid', async () => {
      // Arrange
      const { user } = open('/finances?month=2026-12')

      // Act
      await user.click(await screen.findByRole('tab', { name: 'Recibos' }))

      // Assert
      expect(await screen.findByRole('heading', { name: '27 pagamentos em dezembro' })).toBeInTheDocument()
      const rows = within(screen.getByRole('list', { name: 'Pagamentos do período' })).getAllByRole('listitem')
      expect(rows).toHaveLength(3)
      expect(rows[1]).toHaveTextContent('João Pedro Nunes, pago por Carla Nunes, mãe')
      expect(rows[1]).toHaveTextContent('23/12/2026')
      expect(rows[1]).toHaveTextContent('Falta CPF')
      expect(rows[1]).toHaveTextContent('R$ 180,00')
      expect(receiptsApi.list).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-31', situation: undefined, page: 1, size: 10 })
    })

    it('AC-5 · shows the amount and the payments of each situation', async () => {
      // Arrange
      const list = receiptList()
      vi.spyOn(receiptsApi, 'list').mockResolvedValue({ ...list, totals: { ...list.totals, missing_cpf: { amount: '0.00', payments: 0 } } })

      // Act
      open()

      // Assert
      await screen.findByRole('heading', { name: /26 pagamentos/ })
      expect(total('Prontos para emitir')).toHaveTextContent('R$ 1.300,007 pagamentos')
      expect(total('Falta CPF')).toHaveTextContent('R$ 0,00Nenhum pagamento')
      expect(total('Emitidos')).toHaveTextContent('R$ 3.800,0019 pagamentos')
    })

    it('AC-7 · the situation filters the list and goes to the address', async () => {
      // Arrange
      const { user } = open()
      await screen.findByRole('heading', { name: /27 pagamentos/ })

      // Act
      await choose(user, 'Situação', 'Falta CPF')

      // Assert
      expect(receiptsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ situation: 'missing_cpf' }))
      expect(screen.getByTestId('path')).toHaveTextContent('situation=missing_cpf')
    })

    it('AC-8 · says until when the receipts of the year are accepted, with the way to the fiscal data', async () => {
      // Act
      open()

      // Assert
      expect(await screen.findByText(/Os de 2026 ainda são aceitos até 28\/02\/2027\./)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Dados fiscais' })).toHaveAttribute('href', '/account#fiscal-data')
    })

    it('AC-9 · says that the period has no payment, without the button of the file', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'list').mockResolvedValue(NO_RECEIPTS)

      // Act
      open()

      // Assert
      expect(await screen.findByText(RECEIPT_MESSAGES.empty)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Gerar arquivo' })).not.toBeInTheDocument()
    })

    it.each(FAILURES)('AC-9 · %s shows no total, and trying again loads them', async (_, error) => {
      // Arrange
      vi.spyOn(receiptsApi, 'list').mockRejectedValueOnce(error)
      const { user } = open()
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
      const shown = screen.queryByText('Prontos para emitir')

      // Act
      await user.click(retry)

      // Assert
      expect(shown).not.toBeInTheDocument()
      expect(await screen.findByRole('heading', { name: '27 pagamentos em dezembro' })).toBeInTheDocument()
    })

    it('AC-21 · a file not confirmed has a way back to its page', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'list').mockResolvedValue(receiptList({ waiting: { id: 'f1', receipts: 7 } }))

      // Act
      open()

      // Assert
      expect(await screen.findByRole('link', { name: 'Falta importar na Receita' })).toHaveAttribute('href', '/finances/receipts/f1')
      expect(screen.getByText(RECEIPT_MESSAGES.waitingFile(7))).toBeInTheDocument()
    })
  })

  describe('CPF', () => {
    it('AC-11 · asks for the CPFs of who pays and of the patient, and saves them', async () => {
      // Arrange
      const save = vi.spyOn(receiptsApi, 'choosePayer').mockResolvedValue(PAYER_OPTIONS)
      const { user, dialog } = await openDialog('Completar CPF de João Pedro Nunes, 23/12/2026')
      await dialog.findByText('João Pedro Nunes, 8 anos')
      dialog.getByRole('checkbox', { name: 'Usar nos próximos recibos deste paciente', checked: true })
      fill('CPF de quem paga', CARLA_CPF)
      fill('CPF do paciente', JOAO_CPF)

      // Act
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))

      // Assert
      expect(await findToast(RECEIPT_MESSAGES.payerSaved)).toBeInTheDocument()
      expect(save).toHaveBeenCalledWith('r2', { payerId: 'g1', payerCpf: '52998224725', patientCpf: '11144477735', useForNext: true })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('AC-11 · closing gives the focus back to the payment it was opened from', async () => {
      // Arrange
      const { user } = await openDialog('Completar CPF de João Pedro Nunes, 23/12/2026')

      // Act
      await user.keyboard('{Escape}')

      // Assert
      await waitFor(() => expect(screen.getByRole('button', { name: 'Completar CPF de João Pedro Nunes, 23/12/2026' })).toHaveFocus())
    })

    it('AC-11 · when the patient pays, only their CPF is asked', async () => {
      // Arrange
      const { user, dialog } = await openDialog('Completar CPF de João Pedro Nunes, 23/12/2026')
      await dialog.findByLabelText('CPF de quem paga')

      // Act
      await choose(user, 'Quem paga', 'João Pedro Nunes, paciente')

      // Assert
      expect(dialog.queryByLabelText('CPF de quem paga')).not.toBeInTheDocument()
      expect(dialog.getByLabelText('CPF do paciente')).toBeInTheDocument()
    })

    it('AC-11 · a payment ready may have its CPF corrected, and an issued one may not', async () => {
      // Act
      open()

      // Assert
      expect(await screen.findByRole('button', { name: 'Corrigir CPF de Otávio Lins, 30/12/2026' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /02\/12\/2026/ })).not.toBeInTheDocument()
    })

    it('AC-13 · a CPF that is not valid is not sent', async () => {
      // Arrange
      const save = vi.spyOn(receiptsApi, 'choosePayer')
      const { user, dialog } = await openDialog('Completar CPF de João Pedro Nunes, 23/12/2026')
      await dialog.findByLabelText('CPF de quem paga')
      fill('CPF de quem paga', '111.111.111-11')
      fill('CPF do paciente', JOAO_CPF)

      // Act
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))

      // Assert
      expect(dialog.getByLabelText('CPF de quem paga')).toHaveAccessibleDescription(RECEIPT_MESSAGES.cpf)
      expect(save).not.toHaveBeenCalled()
    })

    it.each([
      ['a CPF of another patient', refused(400, AUTH_MESSAGES.invalidData, { patientCpf: 'Já existe um paciente com este CPF.' }), 'Já existe um paciente com este CPF.'],
      ['a receipt already issued', refused(409, RECEIPT_MESSAGES.issued), RECEIPT_MESSAGES.issued],
      ['a network failure', OFFLINE, AUTH_MESSAGES.unexpected],
    ])('AC-13 · %s keeps what was typed and says why', async (_, error, message) => {
      // Arrange
      vi.spyOn(receiptsApi, 'choosePayer').mockRejectedValue(error)
      const { user, dialog } = await openDialog('Completar CPF de João Pedro Nunes, 23/12/2026')
      await dialog.findByLabelText('CPF de quem paga')
      fill('CPF de quem paga', CARLA_CPF)
      fill('CPF do paciente', JOAO_CPF)

      // Act
      await user.click(dialog.getByRole('button', { name: 'Salvar' }))

      // Assert
      expect(await dialog.findByText(message)).toBeInTheDocument()
      expect(dialog.getByLabelText('CPF do paciente')).toHaveValue(JOAO_CPF)
    })
  })

  describe('file', () => {
    it('AC-15 · shows what goes in the file, what stays out and who answers for it', async () => {
      // Act
      const { dialog } = await openDialog('Gerar arquivo')

      // Assert
      expect(await dialog.findByText('7 recibos, R$ 1.300,00')).toBeInTheDocument()
      expect(dialog.getByText('Pagamentos de 22/12/2026 a 30/12/2026.')).toBeInTheDocument()
      expect(dialog.getByText('1 pagamento fica de fora')).toBeInTheDocument()
      expect(dialog.getByText('João Pedro Nunes, 23/12/2026: faltam o CPF de quem paga e o do paciente.')).toBeInTheDocument()
      expect(dialog.getByLabelText('Descrição no recibo')).toHaveValue('Atendimento psicológico')
      expect(dialog.getByText('Não escreva nada sobre o conteúdo das sessões.')).toBeInTheDocument()
      expect(dialog.getByText('Helena Prado, CRP 06/123456')).toBeInTheDocument()
      expect(dialog.getByText('Sua responsabilidade')).toBeInTheDocument()
    })

    it('AC-15 · of many payments that stay out, shows five and how many more', async () => {
      // Arrange
      const leftOut = Array.from({ length: 8 }, () => PREVIEW.leftOut[0])
      vi.spyOn(receiptsApi, 'preview').mockResolvedValue({ ...PREVIEW, leftOut })

      // Act
      const { dialog } = await openDialog('Gerar arquivo')

      // Assert
      await dialog.findByText('8 pagamentos ficam de fora')
      expect(dialog.getAllByText(/^João Pedro Nunes, /)).toHaveLength(5)
      expect(dialog.getByText('E mais 3.')).toBeInTheDocument()
    })

    it('AC-15 · a failure to load does not say that it is still loading', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'preview').mockRejectedValue(OFFLINE)

      // Act
      const { dialog } = await openDialog('Gerar arquivo')

      // Assert
      expect(await dialog.findByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
      expect(dialog.queryByText('Carregando...')).not.toBeInTheDocument()
    })

    it('AC-16 · saves the file and opens the page with the five steps', async () => {
      // Arrange
      const content = new Blob(['x'])
      const prepare = vi.spyOn(receiptsApi, 'prepare').mockResolvedValue(FILE)
      vi.spyOn(receiptsApi, 'content').mockResolvedValue(content)
      const { user, dialog } = await openDialog('Gerar arquivo')

      // Act
      await user.click(await dialog.findByRole('button', { name: 'Baixar arquivo' }))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Falta importar na Receita' })).toBeInTheDocument()
      expect(prepare).toHaveBeenCalledWith({ from: '2026-12-01', to: '2026-12-31', description: 'Atendimento psicológico' })
      expect(files.saveFile).toHaveBeenCalledWith(content, 'recibos-dezembro-2026.csv')
      expect(within(screen.getByRole('list', { name: 'Como importar' })).getAllByRole('listitem')).toHaveLength(5)
    })

    it('AC-16 · a download that fails is tried again without preparing another file', async () => {
      // Arrange
      const prepare = vi.spyOn(receiptsApi, 'prepare').mockResolvedValue(FILE)
      vi.spyOn(receiptsApi, 'content').mockRejectedValueOnce(OFFLINE).mockResolvedValue(new Blob(['x']))
      const { user, dialog } = await openDialog('Gerar arquivo')
      await user.click(await dialog.findByRole('button', { name: 'Baixar arquivo' }))
      await dialog.findByText(AUTH_MESSAGES.unexpected)

      // Act
      await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Falta importar na Receita' })).toBeInTheDocument()
      expect(prepare).toHaveBeenCalledTimes(1)
    })

    it('AC-17 · a description the file cannot hold is not sent', async () => {
      // Arrange
      const prepare = vi.spyOn(receiptsApi, 'prepare')
      const { user, dialog } = await openDialog('Gerar arquivo')
      await dialog.findByLabelText('Descrição no recibo')
      fill('Descrição no recibo', 'Sessão; dezembro')

      // Act
      await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))

      // Assert
      expect(dialog.getByLabelText('Descrição no recibo')).toHaveAccessibleDescription(RECEIPT_MESSAGES.description)
      expect(prepare).not.toHaveBeenCalled()
    })

    it('AC-18 · without her own CPF, leads to the account in place of the button', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'preview').mockResolvedValue({ ...PREVIEW, professional: { ...PREVIEW.professional, hasCpf: false } })

      // Act
      const { dialog } = await openDialog('Gerar arquivo')

      // Assert
      expect(await dialog.findByText(RECEIPT_MESSAGES.ownCpf)).toBeInTheDocument()
      expect(dialog.getByRole('link', { name: 'Dados fiscais' })).toHaveAttribute('href', '/account#fiscal-data')
      expect(dialog.queryByRole('button', { name: 'Baixar arquivo' })).not.toBeInTheDocument()
    })

    it('AC-19 · shows why the file was refused', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'prepare').mockRejectedValue(refused(409, RECEIPT_MESSAGES.oneYear))
      const { user, dialog } = await openDialog('Gerar arquivo')

      // Act
      await user.click(await dialog.findByRole('button', { name: 'Baixar arquivo' }))

      // Assert
      expect(await dialog.findByText(RECEIPT_MESSAGES.oneYear)).toBeInTheDocument()
    })
  })

  describe('import page', () => {
    it('AC-20 · downloads the same file again', async () => {
      // Arrange
      const content = new Blob(['x'])
      vi.spyOn(receiptsApi, 'content').mockResolvedValue(content)
      const { user } = open('/finances/receipts/f1')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Baixar de novo' }))

      // Assert
      await waitFor(() => expect(files.saveFile).toHaveBeenCalledWith(content, FILE.fileName))
      expect(receiptsApi.content).toHaveBeenCalledWith('f1')
    })

    it('AC-22 · confirming goes back to the receipts of the month and says how many were marked', async () => {
      // Arrange
      const confirm = vi.spyOn(receiptsApi, 'confirm').mockResolvedValue({ issued: 7 })
      const { user } = open('/finances/receipts/f1')
      await user.click(await screen.findByRole('button', { name: 'Já importei os 7 recibos' }))

      // Act
      await user.click(await screen.findByRole('button', { name: 'Já importei' }))

      // Assert
      expect(await findToast('7 recibos marcados como emitidos.')).toBeInTheDocument()
      expect(confirm).toHaveBeenCalledWith('f1')
      expect(screen.getByTestId('path')).toHaveTextContent(RECEIPTS)
    })

    it('AC-22 · asks before marking the payments, and "Voltar" marks none', async () => {
      // Arrange
      const confirm = vi.spyOn(receiptsApi, 'confirm')
      const { user } = open('/finances/receipts/f1')
      await user.click(await screen.findByRole('button', { name: 'Já importei os 7 recibos' }))
      const question = within(await screen.findByRole('alertdialog', { name: 'Confirmar importação' }))
      // Fails here without the warning
      question.getByText('Os 7 pagamentos passam a constar como emitidos e não entram em outro arquivo.')

      // Act
      await user.click(question.getByRole('button', { name: 'Voltar' }))

      // Assert
      expect(confirm).not.toHaveBeenCalled()
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('AC-16 · says what to do when Receita refuses the file, with the way there', async () => {
      // Act
      open('/finances/receipts/f1')

      // Assert
      const step = (await screen.findByText('Clique em Analisar Arquivo')).parentElement!
      expect(step).toHaveTextContent('Se houver erro, a Receita mostra a linha e o campo. Corrija o CPF em Recibos e gere outro arquivo.')
      expect(within(step).getByRole('link', { name: 'Recibos' })).toHaveAttribute('href', RECEIPTS)
    })

    it('AC-22 · a file already confirmed is not confirmed again', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'file').mockResolvedValue({ ...FILE, confirmed: true })

      // Act
      open('/finances/receipts/f1')

      // Assert
      expect(await screen.findByText(RECEIPT_MESSAGES.alreadyConfirmed)).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Importação confirmada' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Já importei/ })).not.toBeInTheDocument()
    })

    it('AC-22 · a failure to confirm stays on the page and says so', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'confirm').mockRejectedValue(OFFLINE)
      const { user } = open('/finances/receipts/f1')
      await user.click(await screen.findByRole('button', { name: 'Já importei os 7 recibos' }))

      // Act
      await user.click(await screen.findByRole('button', { name: 'Já importei' }))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
      expect(screen.getByTestId('path')).toHaveTextContent('/finances/receipts/f1')
    })

    it('AC-24 · a file that is not hers is not found', async () => {
      // Arrange
      vi.spyOn(receiptsApi, 'file').mockRejectedValue(refused(404, RECEIPT_MESSAGES.fileNotFound))

      // Act
      open('/finances/receipts/outro')

      // Assert
      expect(await screen.findByText(RECEIPT_MESSAGES.fileNotFound)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Recibos' })).toBeInTheDocument()
    })
  })
})
