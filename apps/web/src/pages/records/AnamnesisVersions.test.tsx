import { ANAMNESIS_MESSAGES, ANAMNESIS_MODELS, anamnesisQuestions, AUTH_MESSAGES, PATIENT_MESSAGES } from '@favo/shared'
import type { Anamnesis, AnamnesisAnswers } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { anamnesesApi, ApiRequestError, patientsApi } from '@/lib/api'
import { child } from '@/pages/patients/fixtures'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { renderAt } from '@/test/render'
import { findToast } from '@/test/toast'
import { corrected, finished, incomplete, NOT_STARTED, REQUIRED_ANSWERS, version } from './fixtures'

const { sections: ANAMNESIS_SECTIONS } = ANAMNESIS_MODELS.child_adolescent
const ANAMNESIS_QUESTIONS = anamnesisQuestions('child_adolescent')
const COMPLAINT = /Qual é a queixa/
const SCHOOL = 'Qual o nome da escola que estuda?'

function refused(status: number, message: string, fields?: Record<string, string>) {
  return new ApiRequestError(status, message, { message, ...(fields ? { fields } : {}) })
}

async function open(path: string) {
  const view = renderAt(
    `/patients/p2/anamnesis${path}`,
    '*',
    <UnsavedChangesProvider>
      <PatientRoutes />
    </UnsavedChangesProvider>,
  )
  await screen.findByRole('heading', { name: 'Anamnese infantojuvenil' })
  return view
}

const path = () => screen.getByTestId('path').textContent
const button = (name: string) => screen.getByRole('button', { name })
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const answerTo = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling
/** What stays out of the paper; the styles are not loaded in the tests. */
const onPaper = (element: Element) => element.closest(String.raw`.print\:hidden, .hidden:not(.print\:block)`) === null

// SPEC-010 · Print and correct the anamnesis
describe('anamnesis versions', () => {
  beforeEach(() => {
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, cpf: '52998224725' })
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(finished())
    vi.spyOn(anamnesesApi, 'correct').mockImplementation(async (_, { answers }) => corrected(2, answers as AnamnesisAnswers))
    vi.spyOn(anamnesesApi, 'versions').mockResolvedValue({
      versions: [
        { number: 3, savedAt: '2026-12-17T12:05:00.000Z' },
        { number: 2, savedAt: '2026-12-16T15:40:00.000Z' },
        { number: 1, savedAt: '2026-12-16T01:30:00.000Z' },
      ],
    })
    vi.spyOn(anamnesesApi, 'version').mockResolvedValue(version(1))
    vi.stubGlobal('print', vi.fn<() => void>())
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('correcting', () => {
    it('AC-1 · opens the correction with every answer', async () => {
      // Arrange
      const { user } = await open('')

      // Act
      await user.click(screen.getByRole('link', { name: 'Corrigir respostas' }))

      // Assert
      expect(await screen.findByLabelText(COMPLAINT)).toHaveValue(REQUIRED_ANSWERS.mainComplaint)
      expect(ANAMNESIS_SECTIONS.map(({ title }) => screen.getByRole('group', { name: title }))).toHaveLength(10)
      expect(path()).toBe('/patients/p2/anamnesis?edit=1')
    })

    it('AC-1 · saves the correction and shows the new answer', async () => {
      // Arrange
      const { user } = await open('?edit=1')
      type(SCHOOL, 'Escola Azul')

      // Act
      await user.click(button('Salvar correção'))

      // Assert
      expect(await findToast('Correção salva. A versão anterior continua no histórico.')).toBeInTheDocument()
      await waitFor(() => expect(path()).toBe('/patients/p2/anamnesis'))
      expect(answerTo(SCHOOL)).toHaveTextContent('Escola Azul')
      expect(anamnesesApi.correct).toHaveBeenCalledWith('p2', { model: 'child_adolescent', revision: 2, answers: { ...REQUIRED_ANSWERS, school: 'Escola Azul' } })
    })

    it('AC-4 · an erased required answer shows its message and keeps what was typed', async () => {
      // Arrange
      const { user } = await open('?edit=1')
      type(SCHOOL, 'Escola Azul')
      type(COMPLAINT, ' ')

      // Act
      await user.click(button('Salvar correção'))

      // Assert
      await waitFor(() => expect(screen.getByLabelText(COMPLAINT)).toHaveFocus())
      expect(screen.getByLabelText(COMPLAINT)).toHaveAccessibleDescription(new RegExp(ANAMNESIS_MESSAGES.required))
      expect(screen.getByLabelText(SCHOOL)).toHaveValue('Escola Azul')
      expect(anamnesesApi.correct).not.toHaveBeenCalled()
    })

    it('#170 · announces the refusal again when it is the same', async () => {
      // Arrange
      const { user } = await open('?edit=1')
      type(COMPLAINT, ' ')
      await user.click(button('Salvar correção'))
      const first = screen.getByRole('alert')

      // Act
      await user.click(button('Salvar correção'))

      // Assert
      expect(first).not.toBeInTheDocument()
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })

    it.each([
      ['AC-3 · without changes', refused(400, ANAMNESIS_MESSAGES.unchanged), ANAMNESIS_MESSAGES.unchanged],
      ['AC-5 · corrected in another tab', refused(409, ANAMNESIS_MESSAGES.outdated), ANAMNESIS_MESSAGES.outdated],
      ['AC-18 · with a failure in the server', refused(500, 'Internal'), AUTH_MESSAGES.unexpected],
      ['AC-18 · without network', new TypeError('Failed to fetch'), AUTH_MESSAGES.unexpected],
    ])('%s, shows the message and keeps what was typed', async (_, error, message) => {
      // Arrange
      vi.spyOn(anamnesesApi, 'correct').mockRejectedValue(error)
      const { user } = await open('?edit=1')
      type(SCHOOL, 'Escola Azul')

      // Act
      await user.click(button('Salvar correção'))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.getByLabelText(SCHOOL)).toHaveValue('Escola Azul')
    })

    it.each([incomplete(), NOT_STARTED])('AC-6 · one not finished opens to be filled in (%#)', async (anamnesis) => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(anamnesis)

      // Act
      await open('?edit=1&model=child_adolescent')

      // Assert
      expect(button('Próxima')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Salvar correção' })).not.toBeInTheDocument()
    })

    it('AC-7 · "Cancelar" without changes goes back to the answers', async () => {
      // Arrange
      const { user } = await open('?edit=1')

      // Act
      await user.click(screen.getByRole('link', { name: 'Cancelar' }))

      // Assert
      expect(await screen.findByRole('link', { name: 'Corrigir respostas' })).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/anamnesis')
    })

    it('AC-7 · "Cancelar" asks before losing what was typed', async () => {
      // Arrange
      const { user } = await open('?edit=1')
      type(SCHOOL, 'Escola Azul')

      // Act
      await user.click(screen.getByRole('link', { name: 'Cancelar' }))

      // Assert
      expect(await screen.findByRole('alertdialog', { name: 'Sair sem salvar?' })).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/anamnesis?edit=1')
    })

    it('AC-7 · leaving without saving stores nothing', async () => {
      // Arrange
      const { user } = await open('?edit=1')
      type(SCHOOL, 'Escola Azul')
      await user.click(screen.getByRole('link', { name: 'Cancelar' }))

      // Act
      await user.click(button('Sair sem salvar'))

      // Assert
      await waitFor(() => expect(path()).toBe('/patients/p2/anamnesis'))
      expect(answerTo(SCHOOL)).toHaveTextContent(ANAMNESIS_MESSAGES.noAnswer)
      expect(anamnesesApi.correct).not.toHaveBeenCalled()
    })
  })

  describe('leaving the correction', () => {
    it('AC-7 · while the correction is being sent it cannot be cancelled', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'correct').mockReturnValue(new Promise<Anamnesis>(() => {}))
      const { user } = await open('?edit=1')
      type(SCHOOL, 'Escola Azul')

      // Act
      await user.click(button('Salvar correção'))

      // Assert
      expect(await screen.findByRole('button', { name: 'Cancelar' })).toBeDisabled()
      expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
    })

    it('AC-5 · leaving one refused as outdated shows the version of the other tab', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'correct').mockRejectedValue(refused(409, ANAMNESIS_MESSAGES.outdated))
      const { user } = await open('?edit=1')
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(corrected(3, { ...REQUIRED_ANSWERS, school: 'Escola Verde' }))
      type(SCHOOL, 'Escola Azul')
      await user.click(button('Salvar correção'))
      await screen.findByRole('alert')
      await user.click(screen.getByRole('link', { name: 'Cancelar' }))

      // Act
      await user.click(button('Sair sem salvar'))

      // Assert
      expect(await screen.findByText('Versão 3, corrigida em 17/12/2026')).toBeInTheDocument()
      expect(answerTo(SCHOOL)).toHaveTextContent('Escola Verde')
    })
  })

  describe('history', () => {
    it('AC-8 · a correction made meanwhile in another tab brings its answers', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get')
        .mockResolvedValueOnce(corrected(2))
        .mockResolvedValue(corrected(3, { ...REQUIRED_ANSWERS, school: 'Escola Verde' }))

      // Act
      await open('')

      // Assert
      expect(await screen.findByText(/Versão 3 \(atual\)/)).toBeInTheDocument()
      expect(answerTo(SCHOOL)).toHaveTextContent('Escola Verde')
    })

    it('AC-8 · lists the versions with date and time in Brasília', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(corrected(3))

      // Act
      await open('')

      // Assert
      const history = within(await screen.findByRole('region', { name: 'Histórico' }))
      const items = await history.findAllByRole('listitem')
      expect(items.map((item) => item.textContent)).toEqual([
        'Versão 3 (atual) · 17/12/2026 às 09:05',
        'Versão 2 · 16/12/2026 às 12:40',
        'Versão 1 · 15/12/2026 às 22:30',
      ])
    })

    it('AC-9 · a previous version is only to read, with the way to the current one', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(corrected(3, { ...REQUIRED_ANSWERS, school: 'Escola Azul' }))
      const { user } = await open('')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Versão 1' }))

      // Assert
      expect(await screen.findByText('Você está vendo a versão 1, substituída em 16/12/2026.')).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/anamnesis/versions/1')
      expect(answerTo(SCHOOL)).toHaveTextContent(ANAMNESIS_MESSAGES.noAnswer)
      expect(screen.getByRole('link', { name: 'Ver versão atual' })).toHaveAttribute('href', '/patients/p2/anamnesis')
      expect(screen.queryByRole('link', { name: 'Corrigir respostas' })).not.toBeInTheDocument()
    })

    it('AC-10 · one never corrected has no history', async () => {
      // Act
      await open('')

      // Assert
      expect(screen.queryByText('Histórico')).not.toBeInTheDocument()
      expect(anamnesesApi.versions).not.toHaveBeenCalled()
    })

    it('AC-11 · a version that does not exist shows the message and the way to the current one', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'version').mockRejectedValue(refused(404, ANAMNESIS_MESSAGES.versionNotFound))

      // Act
      renderAt('/patients/p2/anamnesis/versions/9', '*', <PatientRoutes />)

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent('Versão não encontrada.')
      expect(screen.getByRole('link', { name: 'Ver versão atual' })).toHaveAttribute('href', '/patients/p2/anamnesis')
    })

    it('AC-17 · a version of a patient that is not found leads to the patients', async () => {
      // Arrange
      const notFound = refused(404, PATIENT_MESSAGES.notFound)
      vi.spyOn(patientsApi, 'get').mockRejectedValue(notFound)
      vi.spyOn(anamnesesApi, 'version').mockRejectedValue(notFound)

      // Act
      renderAt('/patients/p2/anamnesis/versions/1', '*', <PatientRoutes />)

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(PATIENT_MESSAGES.notFound)
      expect(screen.getByRole('link', { name: 'Voltar para pacientes' })).toBeInTheDocument()
    })

    it('AC-18 · when the history fails, the message takes its place and the answers stay', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(corrected(3))
      vi.spyOn(anamnesesApi, 'versions').mockRejectedValue(refused(500, 'Internal'))

      // Act
      await open('')

      // Assert
      const history = within(await screen.findByRole('region', { name: 'Histórico' }))
      expect(await history.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(AUTH_MESSAGES.unexpected)
      expect(answerTo('Data da entrevista')).toHaveTextContent('01/12/2026')
    })

    it('AC-18 · "Tentar novamente" loads the history', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(corrected(3))
      vi.spyOn(anamnesesApi, 'versions')
        .mockRejectedValueOnce(refused(500, 'Internal'))
        .mockRejectedValueOnce(refused(500, 'Internal'))
        .mockResolvedValue({ versions: [{ number: 3, savedAt: '2026-12-17T12:05:00.000Z' }] })
      const { user } = await open('')
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 3000 })

      // Act
      await user.click(retry)

      // Assert
      expect(await screen.findByText(/Versão 3 \(atual\)/)).toBeInTheDocument()
    })
  })

  describe('printing', () => {
    it.each([
      ['a finished one', '', finished()],
      ['an incomplete one', '', incomplete()],
      ['a previous version', '/versions/1', corrected(2)],
    ])('AC-13 · prints %s', async (_, address, anamnesis) => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(anamnesis)
      const { user } = await open(address)

      // Act
      await user.click(button('Imprimir ou salvar em PDF'))

      // Assert
      expect(window.print).toHaveBeenCalledOnce()
    })

    it('AC-13 · with answers not saved, the button is disabled', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete())
      await open('')

      // Act
      type(SCHOOL, 'Escola Azul')

      // Assert
      expect(button('Imprimir ou salvar em PDF')).toBeDisabled()
    })

    it.each(['01/12', '31/02/2026'])('AC-13 · with the date %s typed, which is not saved, the button is disabled', async (typed) => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete())
      await open('')

      // Act
      type(/^Data da entrevista/, typed)

      // Assert
      expect(button('Imprimir ou salvar em PDF')).toBeDisabled()
    })

    it('AC-13 · one not started has nothing to print', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)

      // Act
      await open('?model=child_adolescent')

      // Assert
      expect(screen.queryByRole('button', { name: 'Imprimir ou salvar em PDF' })).not.toBeInTheDocument()
    })

    it('AC-14 · the paper has the identification, the psychologist, the version and every question', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(corrected(3))

      // Act
      await open('')

      // Assert
      expect(answerTo('Nome completo')).toHaveTextContent('Lucas Lima')
      expect(answerTo('Data de nascimento')).toHaveTextContent('10/03/2017')
      expect(answerTo('Responsáveis')).toHaveTextContent('Paula Lima · Mãe')
      const status = screen.getByText('Versão 3, corrigida em 17/12/2026')
      const psychologist = screen.getByText('Preenchida por Ana Souza · CRP 06/12345')
      const questions = screen.getAllByRole('term').filter((term) => ANAMNESIS_QUESTIONS.some(({ label }) => label === term.textContent))
      expect(questions).toHaveLength(ANAMNESIS_QUESTIONS.length)
      const printed = [screen.getByRole('heading', { name: 'Anamnese infantojuvenil' }), status, psychologist, ...questions]
      expect(printed.every(onPaper)).toBe(true)
    })

    it('AC-14 · the buttons, the links, the history and the CPF stay out of the paper', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(corrected(3))

      // Act
      await open('')

      // Assert
      const history = await screen.findByRole('region', { name: 'Histórico' })
      const hidden = [...screen.getAllByRole('button'), ...screen.getAllByRole('link'), history, answerTo('CPF')!]
      expect(hidden.some(onPaper)).toBe(false)
    })

    it('AC-15 · the paper of an incomplete one has what was saved, as incomplete', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete({ school: 'Escola Azul' }))

      // Act
      await open('')

      // Assert
      expect(onPaper(screen.getByText('Incompleta'))).toBe(true)
      expect(answerTo(SCHOOL)).toHaveTextContent('Escola Azul')
      expect(onPaper(answerTo(SCHOOL)!)).toBe(true)
      expect(onPaper(screen.getByLabelText(SCHOOL))).toBe(false)
    })

    it('AC-14 · printing from the browser during a correction gives what is stored', async () => {
      // Arrange
      await open('?edit=1')

      // Act
      type(SCHOOL, 'Escola Azul')

      // Assert
      expect(answerTo(SCHOOL)).toHaveTextContent(ANAMNESIS_MESSAGES.noAnswer)
      expect(onPaper(answerTo(SCHOOL)!)).toBe(true)
      expect(onPaper(screen.getByLabelText(SCHOOL))).toBe(false)
    })

    it('AC-15 · the paper of a version replaced says so', async () => {
      // Act
      await open('/versions/1')

      // Assert
      expect(onPaper(screen.getByText('Versão 1, substituída em 16/12/2026'))).toBe(true)
    })

    it.each(['', '/versions/1'])('AC-16 · the PDF is suggested as "Anamnese", without the name (%#)', async (address) => {
      // Act
      await open(address)

      // Assert
      expect(document.title).toBe('Anamnese')
    })

    it('AC-16 · the title of the app comes back when leaving', async () => {
      // Arrange
      document.title = 'Favo'
      const { unmount } = await open('')

      // Act
      unmount()

      // Assert
      expect(document.title).toBe('Favo')
    })
  })
})
