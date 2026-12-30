import { ANAMNESIS_MESSAGES, ANAMNESIS_MODELS, AUTH_MESSAGES, PATIENT_MESSAGES } from '@favo/shared'
import type { Anamnesis, AnamnesisSaveInput } from '@favo/shared'
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { anamnesisKeys } from '@/hooks/queryKeys'
import { anamnesesApi, ApiRequestError, billingApi, patientsApi, progressNotesApi } from '@/lib/api'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { child } from '@/pages/patients/fixtures'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { OFFLINE } from '@/pages/schedule/test-support'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { findToast, pageRegions } from '@/test/toast'
import { wideScreen } from '@/test/wide-screen'
import { finished, incomplete, NOT_STARTED, progressNoteList, REQUIRED_ANSWERS } from './fixtures'

const { sections: ANAMNESIS_SECTIONS } = ANAMNESIS_MODELS.child_adolescent
const LAST = ANAMNESIS_SECTIONS.length
const CHOSEN = 'model=child_adolescent'

function refused(status: number, message: string, fields?: Record<string, string>) {
  return new ApiRequestError(status, message, { message, ...(fields ? { fields } : {}) })
}

/** With the model already chosen, which only counts while the anamnesis is not started (SPEC-019). */
async function openPage(query = '') {
  const view = renderAt(
    `/patients/p2/anamnesis?${CHOSEN}${query.replace('?', '&')}`,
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

// SPEC-009 · Fill in the anamnesis of a patient
describe('AnamnesisPage', () => {
  beforeEach(() => {
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, cpf: '52998224725' })
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    vi.spyOn(anamnesesApi, 'save').mockImplementation(async (_, { revision, answers, finish }: AnamnesisSaveInput) => {
      const saved = finish ? finished(answers as Record<string, string>) : incomplete(answers as Record<string, string>, revision + 1)
      vi.mocked(anamnesesApi.get).mockResolvedValue(saved)
      return saved
    })
  })

  afterEach(() => {
    onlineManager.setOnline(true)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  describe('filling in', () => {
    it('AC-1 · opens from the page of the patient, in the first section', async () => {
      // Arrange
      const { user } = renderAt('/patients/p2', '*', <PatientRoutes />)
      const section = within(await screen.findByRole('region', { name: 'Anamnese' }))
      await user.click(await section.findByRole('link', { name: 'Preencher anamnese' }))

      // Act
      await user.click(await screen.findByRole('button', { name: 'Começar' }))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Identificação' })).toBeInTheDocument()
      expect(path()).toBe(`/patients/p2/anamnesis?${CHOSEN}`)
      expect(screen.getByText('Lucas Lima. Seção 1 de 10.')).toBeInTheDocument()
    })

    it.each(ANAMNESIS_SECTIONS.map((section, index) => [index + 1, section] as const))(
      'AC-1 · section %i has its questions in order',
      async (number, section) => {
        // Act
        await openPage(`?section=${number}`)

        // Assert
        expect(screen.getByRole('heading', { name: section.title })).toBeInTheDocument()
        const group = screen.getByRole('group', { name: section.title })
        const text = group.textContent!
        const positions = section.questions.map((question, i) =>
          text.indexOf(question.label, i === 0 ? 0 : text.indexOf(section.questions[i - 1].label) + 1),
        )
        expect(positions).not.toContain(-1)
        expect([...positions].sort((a, b) => a - b)).toEqual(positions)
      },
    )

    it('AC-2 · shows the data of the record, with the way to edit them', async () => {
      // Act
      await openPage()

      // Assert
      expect(screen.getByText('Nome completo').nextElementSibling).toHaveTextContent('Lucas Lima')
      expect(screen.getByText('Data de nascimento').nextElementSibling).toHaveTextContent('10/03/2017 (9 anos)')
      expect(screen.getByText('CPF').nextElementSibling).toHaveTextContent('529.982.247-25')
      expect(screen.getByText('Responsáveis').nextElementSibling).toHaveTextContent(/Paula Lima · Mãe.*Carlos Lima · Pai/s)
      expect(screen.getByRole('link', { name: 'Editar dados do paciente' })).toHaveAttribute('href', '/patients/p2/edit')
    })

    it.each([
      ['Próxima', 4, 5],
      ['Anterior', 4, 3],
    ])('AC-3 · "%s" saves and opens the other section', async (name, from, to) => {
      // Arrange
      const { user } = await openPage(`?section=${from}`)
      type('Outras observações sobre o sono', 'Acorda cedo')

      // Act
      await user.click(button(name))

      // Assert
      await waitFor(() => expect(screen.getByRole('heading', { name: ANAMNESIS_SECTIONS[to - 1].title })).toHaveFocus())
      expect(path()).toBe(`/patients/p2/anamnesis?${CHOSEN}&section=${to}`)
      expect(anamnesesApi.save).toHaveBeenCalledWith('p2', { model: 'child_adolescent', revision: 0, answers: { sleepNotes: 'Acorda cedo' }, finish: false })
    })

    it('SPEC-022 AC-22 · on the phone, "Ir para a seção" saves and opens any section', async () => {
      // Arrange
      const { user } = await openPage('?section=4')
      type('Outras observações sobre o sono', 'Acorda cedo')

      // Act
      await choose(user, 'Ir para a seção', '9. Escolar')

      // Assert
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Escolar' })).toHaveFocus())
      expect(anamnesesApi.save).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('navigation', { name: 'Seções da anamnese' })).not.toBeInTheDocument()
    })

    it('SPEC-022 AC-21 · on the computer, the list says the current section and the ones with answers saved', async () => {
      // Arrange
      wideScreen()
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete({ school: 'Escola Azul' }))

      // Act
      await openPage('?section=4')

      // Assert
      const list = within(screen.getByRole('navigation', { name: 'Seções da anamnese' }))
      expect(list.getAllByRole('button')).toHaveLength(LAST)
      expect(list.getByRole('button', { name: 'Identificação, com respostas' })).not.toHaveAttribute('aria-current')
      expect(list.getByRole('button', { name: ANAMNESIS_SECTIONS[3].title })).toHaveAttribute('aria-current', 'step')
      expect(screen.getByText(`Lucas Lima. Seção 4 de ${LAST}.`)).toBeInTheDocument()
    })

    it('SPEC-022 AC-21 · a section of the list saves and opens it', async () => {
      // Arrange
      wideScreen()
      const { user } = await openPage('?section=4')
      type('Outras observações sobre o sono', 'Acorda cedo')

      // Act
      await user.click(button('Escolar'))

      // Assert
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Escolar' })).toHaveFocus())
      expect(button(`${ANAMNESIS_SECTIONS[3].title}, com respostas`)).toBeInTheDocument()
    })

    it('AC-3 · the next save goes over the revision of the one before', async () => {
      // Arrange
      const { user } = await openPage('?section=4')
      type('Outras observações sobre o sono', 'Acorda cedo')
      await user.click(button('Próxima'))
      await screen.findByRole('heading', { name: 'Alimentação' })
      type('Como é a alimentação da criança?', 'Variada')

      // Act
      await user.click(button('Próxima'))

      // Assert
      await waitFor(() =>
        expect(anamnesesApi.save).toHaveBeenLastCalledWith('p2', {
          model: 'child_adolescent',
          revision: 1,
          answers: { sleepNotes: 'Acorda cedo', eatingHabits: 'Variada' },
          finish: false,
        }),
      )
    })

    it('AC-4 · "Salvar e continuar depois" goes back to the patient, where it is incomplete', async () => {
      // Arrange
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')

      // Act
      await user.click(button('Salvar e continuar depois'))

      // Assert
      expect(await findToast(ANAMNESIS_MESSAGES.saved)).toBeInTheDocument()
      const section = within(await screen.findByRole('region', { name: 'Anamnese infantojuvenil' }))
      expect(await section.findByText(/Incompleta/)).toBeInTheDocument()
      expect(section.getByRole('link', { name: 'Continuar anamnese' })).toBeInTheDocument()
    })

    it('#64 · without a connection, it says that the anamnesis did not load', async () => {
      // Arrange
      const { user } = renderAt('/patients/p2', '*', <PatientRoutes />)
      const section = within(await screen.findByRole('region', { name: 'Anamnese' }))
      const link = await section.findByRole('link', { name: 'Preencher anamnese' })
      vi.mocked(anamnesesApi.get).mockRejectedValue(OFFLINE)
      onlineManager.setOnline(false)

      // Act
      await user.click(link)

      // Assert
      expect(await screen.findByRole('button', { name: 'Tentar novamente' }, { timeout: 4000 })).toBeInTheDocument()
      expect(path()).toBe('/patients/p2/anamnesis?model=choose')
    })

    it('#64 · without a connection, the save fails at once and keeps the answers', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'save').mockRejectedValue(OFFLINE)
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')
      onlineManager.setOnline(false)

      // Act
      await user.click(button('Salvar e continuar depois'))

      // Assert
      expect(await screen.findByText(AUTH_MESSAGES.unexpected)).toBeInTheDocument()
      expect(screen.getByLabelText('Qual o nome da escola que estuda?')).toHaveValue('Escola Azul')
    })

    it('AC-5 · shows the answers saved, and nothing where there is none', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete({ sleepNotes: 'Linha 1\nLinha 2', sleepWalks: 'no' }))

      // Act
      await openPage('?section=4')

      // Assert
      expect(screen.getByLabelText('Outras observações sobre o sono')).toHaveValue('Linha 1\nLinha 2')
      const answered = within(screen.getByRole('group', { name: 'A criança é sonâmbula?' }))
      expect(answered.getByLabelText('Não')).toBeChecked()
      const empty = within(screen.getByRole('group', { name: 'A criança apresenta insônia?' }))
      for (const option of ['Sim', 'Não']) expect(empty.getByLabelText(option)).not.toBeChecked()
    })

    it('AC-5 · coming from the patient, shows what was saved meanwhile in another device', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get')
        .mockResolvedValueOnce(incomplete({ school: 'Escola Azul' }, 1))
        .mockResolvedValue(incomplete({ school: 'Escola Verde' }, 2))
      const { user } = renderAt('/patients/p2', '*', <PatientRoutes />)

      // Act
      await user.click(await screen.findByRole('link', { name: 'Continuar anamnese' }))

      // Assert
      expect(await screen.findByLabelText('Qual o nome da escola que estuda?')).toHaveValue('Escola Verde')
    })

    it('AC-6 · after "Limpar resposta" the keyboard stays in the question', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete({ sleepWalks: 'no' }))
      const { user } = await openPage('?section=4')

      // Act
      await user.click(button('Limpar resposta'))

      // Assert
      const question = within(screen.getByRole('group', { name: 'A criança é sonâmbula?' }))
      expect(question.getByLabelText('Sim')).toHaveFocus()
      expect(question.getByLabelText('Sim')).not.toBeChecked()
    })

    it('AC-6 · "Limpar resposta" takes the answer out', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete({ sleepWalks: 'no' }))
      const { user } = await openPage('?section=4')
      await user.click(button('Limpar resposta'))

      // Act
      await user.click(button('Próxima'))

      // Assert
      await waitFor(() => expect(anamnesesApi.save).toHaveBeenCalledWith('p2', { model: 'child_adolescent', revision: 1, answers: {}, finish: false }))
    })

    it.each(['0', '11', 'abc', ''])('AC-17 · the section "%s" opens the first one', async (section) => {
      // Act
      await openPage(`?section=${section}`)

      // Assert
      expect(screen.getByRole('heading', { name: 'Identificação' })).toBeInTheDocument()
    })
  })

  describe('finishing and reading', () => {
    it('AC-8 · finishes and shows every section to read', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(incomplete(REQUIRED_ANSWERS))
      const { user } = await openPage(`?section=${LAST}`)

      // Act
      await user.click(button('Finalizar anamnese'))

      // Assert
      expect(await findToast(ANAMNESIS_MESSAGES.finished)).toBeInTheDocument()
      expect(anamnesesApi.save).toHaveBeenCalledWith('p2', { model: 'child_adolescent', revision: 1, answers: REQUIRED_ANSWERS, finish: true })
      await waitFor(() => expect(pageRegions()).toHaveLength(LAST))
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    })

    it('AC-9 · without the required answers, opens the first one missing and lists them', async () => {
      // Arrange
      const { user } = await openPage(`?section=${LAST}`)
      type('Algo importante que não abordamos?', 'Mudou de casa')

      // Act
      await user.click(button('Finalizar anamnese'))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Identificação' })).toBeInTheDocument()
      expect(screen.getByLabelText(/^Data da entrevista/)).toHaveAccessibleDescription(ANAMNESIS_MESSAGES.required)
      const alert = within(screen.getByRole('alert'))
      expect(alert.getByText(ANAMNESIS_MESSAGES.missing)).toBeInTheDocument()
      expect(alert.getAllByRole('button').map((item) => item.textContent)).toEqual([
        'Data da entrevista',
        'Qual é a queixa que motivou o acompanhamento?',
      ])
      expect(anamnesesApi.save).not.toHaveBeenCalled()
    })

    it('#170 · announces an invalid answer again at each refusal', async () => {
      // Arrange
      const { user } = await openPage()
      type(/^Data da entrevista/, '31/02/2026')
      await user.click(button('Próxima'))
      const first = screen.getByRole('alert')

      // Act
      await user.click(button('Próxima'))

      // Assert
      expect(first).not.toBeInTheDocument()
      expect(screen.getByRole('alert')).toBeInTheDocument()
    })

    it('#170 · announces the missing answers again at each refusal', async () => {
      // Arrange
      const { user } = await openPage(`?section=${LAST}`)
      await user.click(button('Finalizar anamnese'))
      await choose(user, 'Ir para a seção', `${LAST}. Antecedentes Familiares`)
      const first = screen.getByRole('alert')

      // Act
      await user.click(button('Finalizar anamnese'))

      // Assert
      expect(first).not.toBeInTheDocument()
      expect(screen.getByRole('alert')).toHaveTextContent(ANAMNESIS_MESSAGES.missing)
    })

    it('AC-9 · each question missing leads to its section', async () => {
      // Arrange
      const { user } = await openPage(`?section=${LAST}`)
      type('Algo importante que não abordamos?', 'Mudou de casa')
      await user.click(button('Finalizar anamnese'))

      // Act
      await user.click(button('Qual é a queixa que motivou o acompanhamento?'))

      // Assert
      expect(screen.getByRole('heading', { name: 'Queixa Principal' })).toBeInTheDocument()
      expect(screen.getByLabelText(/Qual é a queixa/)).toHaveAccessibleDescription(new RegExp(ANAMNESIS_MESSAGES.required))
    })

    it('AC-9 · keeps what was typed in the last section', async () => {
      // Arrange
      const { user } = await openPage(`?section=${LAST}`)
      type('Algo importante que não abordamos?', 'Mudou de casa')
      await user.click(button('Finalizar anamnese'))
      type(/^Data da entrevista/, '01/12/2026')
      await user.click(button('Qual é a queixa que motivou o acompanhamento?'))
      type(/Qual é a queixa/, 'Medo de escuro')

      // Act
      await choose(user, 'Ir para a seção', `${LAST}. Antecedentes Familiares`)

      // Assert
      expect(await screen.findByLabelText('Algo importante que não abordamos?')).toHaveValue('Mudou de casa')
    })

    it('AC-10 · a finished one shows the answers, the ones missing and the date in Brasília', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(finished({ ...REQUIRED_ANSWERS, plannedChild: 'yes', emergencyPhone: '11912345678' }))

      // Act
      await openPage()

      // Assert
      expect(screen.getByText(/^Finalizada em 15\/12\/2026\./)).toBeInTheDocument()
      const answer = (label: string) => screen.getByText(label).nextElementSibling
      expect(answer('Data da entrevista')).toHaveTextContent('01/12/2026')
      expect(answer('Qual é a queixa que motivou o acompanhamento?')?.textContent).toBe(REQUIRED_ANSWERS.mainComplaint)
      expect(answer('A criança foi planejada ou desejada?')).toHaveTextContent('Sim')
      expect(answer('Em caso de emergência, qual número ligar?')).toHaveTextContent('(11) 91234-5678')
      expect(answer('A gestação foi bem aceita?')).toHaveTextContent(ANAMNESIS_MESSAGES.noAnswer)
    })

    it.each([
      [NOT_STARTED, 'Anamnese', 'Não iniciada.', 'Preencher anamnese'],
      [incomplete(), 'Anamnese infantojuvenil', 'Incompleta.', 'Continuar anamnese'],
      [finished(), 'Anamnese infantojuvenil', 'Finalizada em 15/12/2026.', 'Ver anamnese'],
    ])('SPEC-022 AC-19 · the page of the patient shows where it stands (%#)', async (anamnesis, title, status, action) => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockResolvedValue(anamnesis)

      // Act
      renderAt('/patients/p2', '*', <PatientRoutes />)

      // Assert
      const section = within(await screen.findByRole('region', { name: title }))
      expect(await section.findByText(status)).toBeInTheDocument()
      expect(section.getAllByRole('link').map((link) => link.textContent)).toEqual([action])
    })
  })

  describe('errors', () => {
    it('AC-13 · an answer against its rule keeps the section open with the message under it', async () => {
      // Arrange
      const { user } = await openPage()
      type('Em caso de emergência, qual número ligar?', '1234')

      // Act
      await user.click(button('Próxima'))

      // Assert
      const field = screen.getByLabelText('Em caso de emergência, qual número ligar?')
      expect(field).toHaveAccessibleDescription(ANAMNESIS_MESSAGES.phone)
      expect(field).toHaveValue('(12) 34')
      expect(anamnesesApi.save).not.toHaveBeenCalled()
    })

    it.each(['01/12', '31/02/2026'])('AC-13 · the date %s is refused', async (typed) => {
      // Arrange
      const { user } = await openPage()
      const date = screen.getByLabelText(/^Data da entrevista/)
      fireEvent.change(date, { target: { value: typed } })

      // Act
      await user.click(button('Próxima'))

      // Assert
      expect(date).toHaveAccessibleDescription(ANAMNESIS_MESSAGES.date)
      expect(screen.getByRole('heading', { name: 'Identificação' })).toBeInTheDocument()
    })

    it('AC-13 · shows the message of the API under its question', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'save').mockRejectedValue(
        refused(400, AUTH_MESSAGES.invalidData, { 'answers.school': ANAMNESIS_MESSAGES.short }),
      )
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')

      // Act
      await user.click(button('Próxima'))

      // Assert
      await waitFor(() =>
        expect(screen.getByLabelText('Qual o nome da escola que estuda?')).toHaveAccessibleDescription(ANAMNESIS_MESSAGES.short),
      )
    })

    it.each([
      ['AC-14 · changed elsewhere', refused(409, ANAMNESIS_MESSAGES.outdated), ANAMNESIS_MESSAGES.outdated],
      ['AC-15 · a network failure', refused(0, AUTH_MESSAGES.unexpected), AUTH_MESSAGES.unexpected],
      ['AC-15 · a 500', refused(500, 'Internal'), AUTH_MESSAGES.unexpected],
    ])('%s keeps the section open with what was typed', async (_, failure, message) => {
      // Arrange
      vi.spyOn(anamnesesApi, 'save').mockRejectedValue(failure)
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')

      // Act
      await user.click(button('Próxima'))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(screen.getByLabelText('Qual o nome da escola que estuda?')).toHaveValue('Escola Azul')
      expect(path()).toBe(`/patients/p2/anamnesis?${CHOSEN}`)
    })
  })

  describe('leaving', () => {
    it('AC-16 · a link asks before losing what was typed', async () => {
      // Arrange
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')

      // Act
      await user.click(screen.getByRole('link', { name: 'Lucas Lima' }))

      // Assert
      const dialog = screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })
      expect(dialog).toHaveAccessibleDescription(ANAMNESIS_MESSAGES.leave)
      expect(path()).toBe(`/patients/p2/anamnesis?${CHOSEN}`)
    })

    it.each([
      ['Continuar preenchendo', `/patients/p2/anamnesis?${CHOSEN}`],
      ['Sair sem salvar', '/patients/p2'],
    ])('AC-16 · "%s" ends in %s', async (choice, target) => {
      // Arrange
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')
      await user.click(screen.getByRole('link', { name: 'Lucas Lima' }))

      // Act
      await user.click(button(choice))

      // Assert
      await waitFor(() => expect(path()).toBe(target))
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it.each([
      ['asks when something was typed', true],
      ['does not ask when nothing was', false],
    ])('AC-16 · closing the tab %s', async (_, typed) => {
      // Arrange
      await openPage()
      if (typed) type('Qual o nome da escola que estuda?', 'Escola Azul')
      const event = new Event('beforeunload', { cancelable: true })

      // Act
      window.dispatchEvent(event)

      // Assert
      expect(event.defaultPrevented).toBe(typed)
    })

    it('AC-16 · a save that ends after leaving neither pulls her back nor keeps the answers', async () => {
      // Arrange
      let finishSave: (saved: Anamnesis) => void = () => {}
      vi.spyOn(anamnesesApi, 'save').mockReturnValue(new Promise((resolve) => (finishSave = resolve)))
      const { user, queryClient } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')
      await user.click(button('Próxima'))
      await user.click(screen.getByRole('link', { name: 'Lucas Lima' }))
      await user.click(button('Sair sem salvar'))
      // A page that does not show the anamnesis
      await user.click(await screen.findByRole('link', { name: 'Cadastro' }))
      await waitFor(() => expect(path()).toBe('/patients/p2/registration'))
      await waitFor(() => expect(queryClient.getQueryState(anamnesisKeys.detail('p2'))).toBeUndefined())

      // Act
      await act(async () => finishSave(incomplete({ school: 'Escola Azul' })))

      // Assert
      expect(path()).toBe('/patients/p2/registration')
      expect(queryClient.getQueryState(anamnesisKeys.detail('p2'))).toBeUndefined()
    })

    it('AC-16 · after saving, a link does not ask', async () => {
      // Arrange
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')
      await user.click(button('Próxima'))
      await screen.findByRole('heading', { name: 'Queixa Principal' })

      // Act
      await user.click(screen.getByRole('link', { name: 'Lucas Lima' }))

      // Assert
      await waitFor(() => expect(path()).toBe('/patients/p2'))
    })
  })

  describe('access and secrecy', () => {
    it('AC-18 · a patient that is not found shows the message', async () => {
      // Arrange
      const notFound = refused(404, PATIENT_MESSAGES.notFound)
      vi.spyOn(patientsApi, 'get').mockRejectedValue(notFound)
      vi.spyOn(anamnesesApi, 'get').mockRejectedValue(notFound)

      // Act
      renderAt('/patients/p2/anamnesis', '*', <PatientRoutes />)

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(PATIENT_MESSAGES.notFound)
      expect(screen.getByRole('link', { name: 'Voltar para pacientes' })).toHaveAttribute('href', '/patients')
    })

    it('AC-19 · the anamnesis of a colleague shows the refusal', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'get').mockRejectedValue(refused(403, ANAMNESIS_MESSAGES.notYours))

      // Act
      renderAt('/patients/p2/anamnesis', '*', <PatientRoutes />)

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(ANAMNESIS_MESSAGES.notYours)
      expect(screen.getByRole('link', { name: 'Pacientes' })).toHaveAttribute('href', '/patients')
    })

    it('AC-21 · keeps no answer in the browser', async () => {
      // Arrange
      const setItem = vi.spyOn(Storage.prototype, 'setItem')
      const { user } = await openPage()
      type('Qual o nome da escola que estuda?', 'Escola Azul')

      // Act
      await user.click(button('Próxima'))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Queixa Principal' })).toBeInTheDocument()
      expect(setItem).not.toHaveBeenCalled()
    })
  })
})
