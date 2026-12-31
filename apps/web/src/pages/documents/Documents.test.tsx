import { AUTH_MESSAGES, DOCUMENT_MESSAGES } from '@favo/shared'
import type { DocumentContent, DocumentType, PsychologicalDocument } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { ApiRequestError, documentsApi, myAccountApi, patientsApi } from '@/lib/api'
import { NOW } from '@/pages/care/fixtures'
import { adult } from '@/pages/patients/fixtures'
import { WithDrawers } from '@/test/WithDrawers'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { ACCOUNT, DEFAULTS, draftOf, issuedOf, NO_DOCUMENTS, summary } from './fixtures'

const BASE = '/patients/p1/documents'
const refusal = (status: number, message: string, fields = {}) => new ApiRequestError(status, message, { message, fields })
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const button = (name: string) => screen.getByRole('button', { name })
const path = () => screen.getByTestId('path')

/** A server with one document, which keeps what is saved. */
function serve(first?: PsychologicalDocument) {
  let stored = first
  const answer = (next: PsychologicalDocument) => Promise.resolve((stored = next))
  vi.spyOn(documentsApi, 'get').mockImplementation(() => (stored ? Promise.resolve(stored) : Promise.reject(refusal(404, DOCUMENT_MESSAGES.notFound))))
  return {
    create: vi.spyOn(documentsApi, 'create').mockImplementation((_, { id, type, content }) => answer({ ...draftOf(type, content), id })),
    save: vi
      .spyOn(documentsApi, 'save')
      .mockImplementation((_, id, { revision, content }) => answer({ ...draftOf(stored!.type as DocumentType, content, revision + 1), id })),
    issue: vi.spyOn(documentsApi, 'issue').mockImplementation((_, id) => answer({ ...issuedOf(stored!.type as DocumentType, stored!.content), id })),
    deliver: vi.spyOn(documentsApi, 'deliver').mockImplementation((_, id, input) =>
      answer({ ...stored!, id, status: 'delivered', delivery: { ...input, interviewReason: null, to: 'patient', date: '2026-12-30', savedAt: NOW.toISOString() } }),
    ),
  }
}

const open = (address: string) =>
  renderAt(
    address,
    '*',
    <UnsavedChangesProvider>
      <WithDrawers>
        <PatientRoutes />
      </WithDrawers>
    </UnsavedChangesProvider>,
  )

const REPORT: DocumentContent = {
  purpose: 'Continuidade do cuidado',
  demand: 'Procurou por medo de dirigir.',
  resources: 'Entrevistas.',
  analysis: 'Avançou.',
  conclusion: 'Segue em acompanhamento.',
}

describe('SPEC-026 · documents', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    vi.spyOn(patientsApi, 'get').mockResolvedValue(adult)
    vi.spyOn(myAccountApi, 'get').mockResolvedValue(ACCOUNT)
    vi.spyOn(documentsApi, 'defaults').mockResolvedValue(DEFAULTS)
    vi.spyOn(documentsApi, 'list').mockResolvedValue(NO_DOCUMENTS)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('list and kinds', () => {
    it('AC-18 · shows how each document stands', async () => {
      // Arrange
      vi.mocked(documentsApi.list).mockResolvedValue({
        ...NO_DOCUMENTS,
        documents: [
          summary(),
          summary({ id: 'd2', type: 'certificate', status: 'issued', purpose: 'Justificar falta', issuedOn: '2026-12-30' }),
          summary({ id: 'd3', type: 'declaration', status: 'delivered', purpose: 'Comprovação', issuedOn: '2026-12-28', deliveredOn: '2026-12-30' }),
        ],
      })

      // Act
      open(BASE)

      // Assert
      const items = within(await screen.findByRole('region', { name: 'Documentos' })).getAllByRole('listitem')
      expect(items.map((item) => item.textContent)).toEqual([
        'Relatório psicológicoPedido por Mari. Começado em 28/12/2026.Rascunho',
        'Atestado psicológicoJustificar falta. Emitido em 30/12/2026.Falta entregar',
        'DeclaraçãoComprovação. Emitida em 28/12/2026 e entregue em 30/12/2026.Entregue',
      ])
      expect(within(items[0]).getByRole('link')).toHaveAttribute('href', `${BASE}/d1`)
      expect(screen.getByText('Cada documento emitido fica guardado por no mínimo 5 anos, com o protocolo de entrega.')).toBeInTheDocument()
    })

    it('AC-18 · with nothing, says so', async () => {
      // Act
      open(BASE)

      // Assert
      expect(await screen.findByText('Nenhum documento ainda.')).toBeInTheDocument()
    })

    it('AC-1 · lists the five kinds with their warnings, each leading to its form', async () => {
      // Arrange
      const { user } = open(BASE)

      // Act
      await user.click(await screen.findByRole('link', { name: 'Novo documento' }))

      // Assert
      const links = await screen.findAllByRole('link', { name: /^Escrever/ })
      expect(links.map((link) => link.getAttribute('href'))).toEqual(
        ['declaration', 'certificate', 'report', 'assessment', 'opinion'].map((type) => `${BASE}/new/${type}`),
      )
      expect(screen.getByText('Não pode citar sintomas nem estados psicológicos.')).toBeInTheDocument()
      expect(screen.getByText('Não resulta de atendimento nem de avaliação. Exige referências.')).toBeInTheDocument()
    })

    it('AC-19 · says when the kind does not exist, or the documents are of a colleague', async () => {
      // Arrange
      open(`${BASE}/new/other`)
      expect(await screen.findByRole('alert')).toHaveTextContent(DOCUMENT_MESSAGES.type)
      vi.mocked(documentsApi.list).mockRejectedValue(refusal(403, DOCUMENT_MESSAGES.notYours))

      // Act
      open(BASE)

      // Assert
      expect(await screen.findByText(DOCUMENT_MESSAGES.notYours)).toBeInTheDocument()
    })
  })

  describe('declaration and certificate', () => {
    it('AC-2 · comes filled in, and the preview follows what is typed', async () => {
      // Arrange
      open(`${BASE}/new/declaration`)
      await screen.findByLabelText('Finalidade')

      // Act
      fill('Finalidade', 'Comprovação junto à empresa')

      // Assert
      const preview = screen.getByRole('article', { name: 'Declaração' })
      expect(preview).toHaveTextContent(
        'Declaro, para comprovação junto à empresa, que Mari está em acompanhamento psicológico desde 9 de março de 2026, às segundas-feiras, das 09:00 às 09:50, em São Paulo.',
      )
      expect(preview).toHaveTextContent('Esta declaração vale por 30 dias.')
      expect(preview).toHaveTextContent('São Paulo, 30 de dezembro de 2026.Helena PradoCRP 06/123456')
      expect(screen.getByLabelText('Acompanhamento desde')).toHaveValue('09/03/2026')
    })

    it('AC-9 · stores and issues it at once, then shows what was issued', async () => {
      // Arrange
      const server = serve()
      const { user } = open(`${BASE}/new/declaration`)
      await screen.findByLabelText('Finalidade')
      fill('Finalidade', 'Comprovação')
      await user.click(button('Emitir declaração'))
      const question = await screen.findByRole('alertdialog', { name: 'Emitir declaração?' })
      expect(question).toHaveTextContent('Depois de emitida, o texto não muda. Para corrigir, você emite outra.')
      expect(server.create).not.toHaveBeenCalled()

      // Act
      await user.click(within(question).getByRole('button', { name: 'Emitir declaração' }))

      // Assert
      expect(await findToast('Declaração emitida.')).toBeInTheDocument()
      expect(await screen.findByText('Emitida em 30/12/2026. Para corrigir, emita outra: esta continua guardada.')).toBeInTheDocument()
      const { id } = server.create.mock.calls[0][1]
      expect(server.issue).toHaveBeenCalledExactlyOnceWith('p1', id, 1)
      expect(path()).toHaveTextContent(`${BASE}/${id}`)
      expect(screen.queryByRole('form')).not.toBeInTheDocument()
    })

    it('AC-9 · Enter in a field stores the draft and issues nothing', async () => {
      // Arrange
      const server = serve()
      const { user } = open(`${BASE}/new/declaration`)
      await user.click(await screen.findByLabelText('Finalidade'))

      // Act
      await user.keyboard('Comprovação{Enter}')

      // Assert
      expect(await findToast(DOCUMENT_MESSAGES.draftSaved)).toBeInTheDocument()
      expect(server.create).toHaveBeenCalledOnce()
      expect(server.issue).not.toHaveBeenCalled()
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('AC-4, AC-10 · shows what is missing under each field and issues nothing', async () => {
      // Arrange
      const server = serve()
      const { user } = open(`${BASE}/new/certificate`)
      await screen.findByLabelText('Finalidade')

      // Act
      await user.click(button('Emitir atestado'))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(DOCUMENT_MESSAGES.incomplete)
      expect(screen.getByLabelText('Finalidade')).toHaveAccessibleDescription('Informe a finalidade.')
      expect(screen.getByLabelText('Fiz a avaliação psicológica e tenho o registro')).toHaveAccessibleDescription(
        'O atestado só pode ser emitido com uma avaliação psicológica feita por você.',
      )
      expect(server.create).not.toHaveBeenCalled()
    })

    it('AC-7 · stores an incomplete draft and goes on in its address', async () => {
      // Arrange
      const server = serve()
      const { user } = open(`${BASE}/new/declaration`)
      await screen.findByLabelText('Finalidade')

      // Act
      await user.click(button('Salvar rascunho'))

      // Assert
      expect(await findToast('Rascunho salvo.')).toBeInTheDocument()
      await waitFor(() => expect(path()).toHaveTextContent(`${BASE}/${server.create.mock.calls[0][1].id}`))
      // The page of the draft takes the place of the one that made it, which also said it for a moment
      await waitFor(() => expect(screen.getByText('Mari. Rascunho salvo às 10:42.')).toBeInTheDocument())
    })

    it('AC-13, AC-21 · a failure keeps what was typed, and trying again sends the same document', async () => {
      // Arrange
      const server = serve()
      server.create.mockRejectedValueOnce(refusal(0, AUTH_MESSAGES.unexpected))
      const { user } = open(`${BASE}/new/declaration`)
      await screen.findByLabelText('Finalidade')
      fill('Finalidade', 'Comprovação')
      await user.click(button('Salvar rascunho'))
      expect(await screen.findByRole('alert')).toHaveTextContent(AUTH_MESSAGES.unexpected)
      expect(screen.getByLabelText('Finalidade')).toHaveValue('Comprovação')

      // Act
      await user.click(button('Salvar rascunho'))

      // Assert
      await waitFor(() => expect(server.create).toHaveBeenCalledTimes(2))
      expect(server.create.mock.calls[1]).toEqual(server.create.mock.calls[0])
    })
  })

  describe('in parts', () => {
    it.each<[DocumentType, string[]]>([
      ['report', ['1. Identificação', '2. Descrição da demanda', '3. Procedimento', '4. Análise', '5. Conclusão e validade']],
      ['assessment', ['1. Identificação', '2. Descrição da demanda', '3. Procedimento', '4. Análise', '5. Conclusão e validade', '6. Referências']],
      ['opinion', ['1. Identificação', '2. Descrição da demanda', '3. Análise', '4. Conclusão e validade', '5. Referências']],
    ])('AC-5 · the kind %s has its own parts', async (type, titles) => {
      // Act
      open(`${BASE}/new/${type}`)

      // Assert
      const parts = within(await screen.findByRole('navigation', { name: 'Partes do documento' })).getAllByRole('button')
      expect(parts.map((part) => part.textContent)).toEqual(titles)
    })

    it('AC-5 · saves and opens the next part', async () => {
      // Arrange
      const server = serve()
      const { user } = open(`${BASE}/new/report`)
      await screen.findByLabelText('Finalidade')
      fill('Finalidade', 'Continuidade')

      // Act
      await user.click(button('Salvar e continuar'))

      // Assert
      const heading = await screen.findByRole('heading', { name: 'Descrição da demanda' })
      await waitFor(() => expect(heading).toHaveFocus())
      expect(screen.getByText('Mari. Rascunho salvo às 10:42.')).toBeInTheDocument()
      expect(button('2. Descrição da demanda')).toHaveAttribute('aria-current', 'step')
      expect(server.create.mock.calls[0][1].content).toMatchObject({ purpose: 'Continuidade', meetings: '38' })
    })

    it.each([
      ['', 'Medo de dirigir.'],
      ['Já escrito.', 'Já escrito.\n\nMedo de dirigir.'],
    ])('AC-6 · uses the demand of the care as a base over %j', async (demand, expected) => {
      // Arrange
      serve(draftOf('report', { demand }))
      const { user } = open(`${BASE}/d1?part=2`)

      // Act
      await user.click(await screen.findByRole('button', { name: 'Usar como base' }))

      // Assert
      expect(screen.getByLabelText('Texto')).toHaveValue(expected)
    })

    it('AC-6 · brings the sessions done, and offers no demand when there is none', async () => {
      // Arrange
      vi.mocked(documentsApi.defaults).mockResolvedValue({ ...DEFAULTS, demand: '' })
      const { user } = open(`${BASE}/new/report`)
      await user.click(await screen.findByRole('button', { name: '2. Descrição da demanda' }))
      expect(screen.queryByRole('button', { name: 'Usar como base' })).not.toBeInTheDocument()

      // Act
      await user.click(button('3. Procedimento'))

      // Assert
      expect(screen.getByLabelText('Encontros')).toHaveValue('38')
      expect(screen.getByLabelText('Duração de cada um')).toHaveValue('50 minutos')
    })

    it('AC-8 · says it was changed in another tab and keeps what was typed', async () => {
      // Arrange
      const server = serve(draftOf('report', REPORT))
      server.save.mockRejectedValue(refusal(409, DOCUMENT_MESSAGES.outdated))
      const { user } = open(`${BASE}/d1?part=4`)
      await screen.findByLabelText('Texto')
      fill('Texto', 'Outra análise.')

      // Act
      await user.click(button('Salvar e continuar'))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(DOCUMENT_MESSAGES.outdated)
      expect(screen.getByLabelText('Texto')).toHaveValue('Outra análise.')
    })

    it('AC-9 · issues from the preview, which says there is no way back', async () => {
      // Arrange
      const server = serve(draftOf('report', REPORT))
      const { user } = open(`${BASE}/d1`)
      await user.click(await screen.findByRole('button', { name: 'Ver prévia' }))
      expect(screen.getByRole('heading', { name: 'Emitir não tem volta' })).toBeInTheDocument()
      expect(screen.getByText('Depois de emitido, o texto não muda. Para corrigir, você emite outro.')).toBeInTheDocument()
      expect(screen.getByRole('article')).toHaveTextContent('5. ConclusãoSegue em acompanhamento.')

      // Act
      await user.click(button('Emitir relatório'))

      // Assert
      expect(await findToast('Relatório emitido.')).toBeInTheDocument()
      expect(await screen.findByText('Emitido em 30/12/2026. Para corrigir, emita outro: este continua guardado.')).toBeInTheDocument()
      expect(server.save).not.toHaveBeenCalled()
      expect(server.issue).toHaveBeenCalledExactlyOnceWith('p1', 'd1', 1)
    })

    it('AC-10 · says in which part something is missing, and leads to it', async () => {
      // Arrange
      const server = serve(draftOf('assessment', REPORT))
      const { user } = open(`${BASE}/d1?part=preview`)
      await user.click(await screen.findByRole('button', { name: 'Emitir laudo' }))
      expect(await screen.findByRole('alert')).toHaveTextContent('6. Referências: Sem referências, o documento não pode ser emitido.')

      // Act
      await user.click(button('6. Referências'))

      // Assert
      expect(await screen.findByRole('textbox', { name: 'Referências' })).toHaveAccessibleDescription('Sem referências, o documento não pode ser emitido.')
      expect(server.issue).not.toHaveBeenCalled()
    })

    it('AC-21 · asks before leaving with something not saved', async () => {
      // Arrange
      serve(draftOf('report', REPORT))
      const { user } = open(`${BASE}/d1?part=4`)
      await screen.findByLabelText('Texto')
      fill('Texto', 'Outra análise.')

      // Act
      await user.click(screen.getByRole('link', { name: 'Documentos de Mari' }))

      // Assert
      expect(await screen.findByRole('alertdialog')).toHaveTextContent(DOCUMENT_MESSAGES.leave)
      expect(path()).toHaveTextContent(`${BASE}/d1`)
    })
  })

  describe('issued', () => {
    it('AC-14 · prints with the protocol, under a title without the name of the patient', async () => {
      // Arrange
      serve(issuedOf('report', REPORT))
      const print = vi.spyOn(window, 'print').mockImplementation(() => {})
      const { user } = open(`${BASE}/d1`)
      const action = await screen.findByRole('button', { name: 'Imprimir com protocolo' })

      // Act
      await user.click(action)

      // Assert
      expect(print).toHaveBeenCalledOnce()
      const protocol = screen.getByRole('region', { name: 'Protocolo de entrega' })
      expect(protocol).toHaveTextContent('Documento:Relatório psicológicoData de emissão:30/12/2026Emitido por:Helena Prado, CRP 06/123456')
      for (const line of ['Nome de quem recebeu', 'Data', 'Assinatura']) expect(within(protocol).getByText(line)).toBeInTheDocument()
      expect(document.title).toBe('Relatório psicológico')
    })

    it.each<[DocumentType, string]>([
      ['assessment', 'Imprima, assine e entregue em uma entrevista devolutiva, com o protocolo.'],
      ['opinion', 'Imprima, assine e entregue a quem pediu, com o protocolo.'],
      ['certificate', 'Imprima, assine e entregue. Quem recebe assina o protocolo.'],
    ])('AC-14 · says how the kind %s is delivered', async (type, text) => {
      // Arrange
      serve(issuedOf(type))

      // Act
      open(`${BASE}/d1`)

      // Assert
      expect(await screen.findByText(text)).toBeInTheDocument()
    })

    it('AC-15 · records the delivery and goes back to the list', async () => {
      // Arrange
      const server = serve(issuedOf('declaration'))
      const { user } = open(`${BASE}/d1`)
      await user.click(await screen.findByRole('link', { name: 'Registrar entrega' }))
      await user.click(await screen.findByLabelText('O protocolo foi assinado e está guardado'))

      await user.click(button('Salvar entrega'))
      const question = await screen.findByRole('alertdialog', { name: 'Salvar a entrega?' })
      expect(question).toHaveTextContent('Fica registrado que não houve entrevista devolutiva. Depois de salva, a entrega não pode ser alterada.')
      expect(server.deliver).not.toHaveBeenCalled()

      // Act
      await user.click(within(question).getByRole('button', { name: 'Salvar entrega' }))

      // Assert
      expect(await findToast('Entrega registrada.')).toBeInTheDocument()
      expect(path()).toHaveTextContent(BASE)
      expect(server.deliver).toHaveBeenCalledWith('p1', 'd1', {
        date: '2026-12-30',
        to: 'patient',
        name: 'Mari',
        protocolSigned: true,
        interview: false,
        interviewReason: null,
      })
    })

    it('AC-16 · a report without the interview asks for the reason', async () => {
      // Arrange
      const server = serve(issuedOf('report', REPORT))
      const { user } = open(`${BASE}/d1/delivery`)
      await screen.findByRole('button', { name: 'Salvar entrega' })

      // Act
      await user.click(button('Salvar entrega'))

      // Assert
      expect(screen.getByLabelText('Por que não houve entrevista')).toHaveAccessibleDescription(DOCUMENT_MESSAGES.interviewReason)
      expect(server.deliver).not.toHaveBeenCalled()
    })

    it('AC-16 · an opinion does not ask about the interview, and is delivered to who asked', async () => {
      // Arrange
      serve(issuedOf('opinion', { requestedBy: 'Vara de Família' }))

      // Act
      open(`${BASE}/d1/delivery`)

      // Assert
      expect(await screen.findByLabelText('Nome de quem recebeu')).toHaveValue('Vara de Família')
      expect(screen.queryByLabelText('Houve entrevista devolutiva')).not.toBeInTheDocument()
    })

    it('AC-15 · a name that was typed is kept when who received it changes', async () => {
      // Arrange
      serve(issuedOf('declaration'))
      const { user } = open(`${BASE}/d1/delivery`)
      await screen.findByLabelText('Nome de quem recebeu')
      await choose(user, 'Entregue a', 'Outra pessoa')
      expect(screen.getByLabelText('Nome de quem recebeu')).toHaveValue('')
      fill('Nome de quem recebeu', 'Rui Prado')

      // Act
      await choose(user, 'Entregue a', 'Quem pediu')

      // Assert
      expect(screen.getByLabelText('Nome de quem recebeu')).toHaveValue('Rui Prado')
    })

    it.each([
      ['a draft', draftOf('report'), DOCUMENT_MESSAGES.notIssued],
      [
        'one already delivered',
        {
          ...issuedOf('report', REPORT),
          delivery: { date: '2026-12-30', to: 'patient', name: 'Mari', protocolSigned: true, interview: true, interviewReason: null, savedAt: NOW.toISOString() },
        } as PsychologicalDocument,
        DOCUMENT_MESSAGES.alreadyDelivered,
      ],
    ])('AC-17 · there is no form for %s', async (_, document, message) => {
      // Arrange
      serve(document)

      // Act
      open(`${BASE}/d1/delivery`)

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.queryByRole('form')).not.toBeInTheDocument()
    })

    it('AC-19, AC-21 · says it does not exist, or offers to try again', async () => {
      // Arrange
      serve()
      const { user } = open(`${BASE}/d1`)
      expect(await screen.findByText(DOCUMENT_MESSAGES.notFound)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ver documentos' })).toHaveAttribute('href', BASE)
      vi.mocked(documentsApi.list).mockRejectedValue(refusal(500, AUTH_MESSAGES.unexpected))

      // Act
      await user.click(screen.getByRole('link', { name: 'Ver documentos' }))

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 5000 })).toBeInTheDocument()
    })
  })
})
