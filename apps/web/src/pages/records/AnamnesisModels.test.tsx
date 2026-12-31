import { ANAMNESIS_MESSAGES, ANAMNESIS_MODELS } from '@favo/shared'
import type { AnamnesisAnswers, AnamnesisSaveInput } from '@favo/shared'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UnsavedChangesProvider } from '@/components/UnsavedChanges'
import { anamnesesApi, ApiRequestError, billingApi, patientsApi, progressNotesApi } from '@/lib/api'
import { billingList, NO_TOTALS } from '@/pages/finances/fixtures'
import { child } from '@/pages/patients/fixtures'
import { PatientRoutes } from '@/pages/patients/PatientRoutes'
import { choose } from '@/test/choose'
import { renderAt } from '@/test/render'
import { corrected, finished, incomplete, NOT_STARTED, ofModel, progressNoteList, REQUIRED_ANSWERS, version } from './fixtures'

const { sections } = ANAMNESIS_MODELS.adult
const CHOICE = 'Escolha o modelo da anamnese'
const OCCUPATION = 'Profissão ou ocupação'
const SCHOOL = 'Qual o nome da escola que estuda?'

const render = (address = '/anamnesis?model=choose') =>
  renderAt(
    `/patients/p2${address}`,
    '*',
    <UnsavedChangesProvider>
      <PatientRoutes />
    </UnsavedChangesProvider>,
  )
const path = () => screen.getByTestId('path').textContent
const button = (name: string) => screen.getByRole('button', { name })
const pageTitle = (name: string) => screen.findByRole('heading', { level: 1, name })
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

function aged(age: number) {
  vi.mocked(patientsApi.get).mockResolvedValue({ ...child, age })
}

// SPEC-019 · Choose the anamnesis model of each patient
describe('anamnesis models', () => {
  beforeEach(() => {
    vi.spyOn(patientsApi, 'get').mockResolvedValue({ ...child, age: 35, guardians: [] })
    vi.spyOn(billingApi, 'summary').mockResolvedValue(NO_TOTALS)
    vi.spyOn(billingApi, 'list').mockResolvedValue(billingList())
    vi.spyOn(progressNotesApi, 'list').mockResolvedValue(progressNoteList())
    vi.spyOn(anamnesesApi, 'get').mockResolvedValue(NOT_STARTED)
    vi.spyOn(anamnesesApi, 'versions').mockResolvedValue({ versions: [] })
    vi.spyOn(anamnesesApi, 'save').mockImplementation(async (_, { model, revision, answers, finish }: AnamnesisSaveInput) => {
      const saved = finish ? finished(answers as AnamnesisAnswers) : incomplete(answers as AnamnesisAnswers, revision + 1)
      return ofModel(saved, model!)
    })
    vi.spyOn(anamnesesApi, 'correct').mockImplementation(async (_, { answers }) => ofModel(corrected(2, answers as AnamnesisAnswers), 'adult'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('choosing', () => {
    it('AC-1 · shows the two models with their descriptions', async () => {
      // Act
      render()

      // Assert
      expect(await pageTitle('Anamnese')).toBeInTheDocument()
      const options = within(screen.getByRole('group', { name: CHOICE })).getAllByRole('radio')
      expect(options).toHaveLength(2)
      expect(options[0]).toHaveAccessibleName('Infantojuvenil')
      expect(options[0]).toHaveAccessibleDescription('Para crianças e adolescentes, respondida com a família.')
      expect(options[1]).toHaveAccessibleName('Adulto')
      expect(options[1]).toHaveAccessibleDescription('Para adultos: demanda, saúde, história de vida, relações e trabalho.')
      expect(button('Começar')).toBeInTheDocument()
    })

    it.each([
      [17, 'Infantojuvenil'],
      [18, 'Adulto'],
    ])('AC-1 · for a patient of %i years, "%s" is already selected', async (age, name) => {
      // Arrange
      aged(age)

      // Act
      render()

      // Assert
      expect(await screen.findByRole('radio', { name })).toBeChecked()
    })

    it.each([
      [35, 'Infantojuvenil', 'child_adolescent', 'Anamnese infantojuvenil'],
      [9, 'Adulto', 'adult', 'Anamnese de adulto'],
    ])('AC-1 · a patient of %i years can have the other model, "%s"', async (age, name, model, title) => {
      // Arrange
      aged(age)
      const { user } = render()
      await user.click(await screen.findByRole('radio', { name }))

      // Act
      await user.click(button('Começar'))

      // Assert
      expect(await pageTitle(title)).toBeInTheDocument()
      expect(path()).toBe(`/patients/p2/anamnesis?model=${model}`)
    })

    it('AC-2 · "Começar" opens the first section, from its title, and stores nothing', async () => {
      // Arrange
      const { user } = render()

      // Act
      await user.click(await screen.findByRole('button', { name: 'Começar' }))

      // Assert
      expect(await pageTitle('Anamnese de adulto')).toHaveFocus()
      expect(screen.getByRole('heading', { name: 'Identificação' })).toBeInTheDocument()
      expect(anamnesesApi.save).not.toHaveBeenCalled()
    })

    it('AC-2 · a reload opens the model of the address', async () => {
      // Act
      render('/anamnesis?model=adult&section=2')

      // Assert
      expect(await pageTitle('Anamnese de adulto')).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Demanda' })).toBeInTheDocument()
    })

    it('AC-3 · "Trocar modelo" goes back to the choice', async () => {
      // Arrange
      const { user } = render('/anamnesis?model=adult')

      // Act
      await user.click(await screen.findByRole('link', { name: 'Trocar modelo' }))

      // Assert
      expect(await pageTitle('Anamnese')).toHaveFocus()
      expect(screen.getByRole('group', { name: CHOICE })).toBeInTheDocument()
    })

    it('AC-3 · with answers typed, "Trocar modelo" asks first', async () => {
      // Arrange
      const { user } = render('/anamnesis?model=adult')
      await pageTitle('Anamnese de adulto')
      type(OCCUPATION, 'Professora')

      // Act
      await user.click(screen.getByRole('link', { name: 'Trocar modelo' }))

      // Assert
      expect(screen.getByRole('alertdialog', { name: 'Sair sem salvar?' })).toHaveAccessibleDescription(ANAMNESIS_MESSAGES.leave)
      expect(path()).toBe('/patients/p2/anamnesis?model=adult')
    })

    it('AC-3 · leaving without saving opens the choice', async () => {
      // Arrange
      const { user } = render('/anamnesis?model=adult')
      await pageTitle('Anamnese de adulto')
      type(OCCUPATION, 'Professora')
      await user.click(screen.getByRole('link', { name: 'Trocar modelo' }))

      // Act
      await user.click(button('Sair sem salvar'))

      // Assert
      expect(await screen.findByRole('group', { name: CHOICE })).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Anamnese' })).toHaveFocus())
    })

    it('AC-3 · after the first save, the model can no longer be changed', async () => {
      // Arrange
      const { user } = render('/anamnesis?model=adult')
      await pageTitle('Anamnese de adulto')
      type(OCCUPATION, 'Professora')

      // Act
      await user.click(button('Próxima'))

      // Assert
      expect(await screen.findByRole('heading', { name: 'Demanda' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Trocar modelo' })).not.toBeInTheDocument()
    })

    it.each(['couple', '', 'toString'])('AC-4 · the model "%s" of the address opens the choice', async (model) => {
      // Act
      render(`/anamnesis?model=${model}`)

      // Assert
      expect(await screen.findByRole('group', { name: CHOICE })).toBeInTheDocument()
    })
  })

  describe('the adult model', () => {
    it.each(sections.map((section, index) => [index + 1, section] as const))(
      'AC-5 · section %i has its questions in order',
      async (number, section) => {
        // Act
        render(`/anamnesis?model=adult&section=${number}`)

        // Assert
        const group = await screen.findByRole('group', { name: section.title })
        const text = group.textContent!
        const positions = section.questions.map(({ label }) => text.indexOf(label))
        expect(positions).not.toContain(-1)
        expect([...positions].sort((a, b) => a - b)).toEqual(positions)
      },
    )

    it('AC-5 · saves the answers with the model', async () => {
      // Arrange
      const { user } = render('/anamnesis?model=adult')
      await pageTitle('Anamnese de adulto')
      type(OCCUPATION, 'Professora')

      // Act
      await user.click(button('Próxima'))

      // Assert
      await waitFor(() =>
        expect(anamnesesApi.save).toHaveBeenCalledWith('p2', { model: 'adult', revision: 0, answers: { occupation: 'Professora' }, finish: false }),
      )
    })

    it('AC-5 · corrects the answers with the model', async () => {
      // Arrange
      vi.mocked(anamnesesApi.get).mockResolvedValue(ofModel(finished(), 'adult'))
      const { user } = render('/anamnesis?edit=1')
      await pageTitle('Anamnese de adulto')
      type(OCCUPATION, 'Diretora')

      // Act
      await user.click(button('Salvar correção'))

      // Assert
      await waitFor(() =>
        expect(anamnesesApi.correct).toHaveBeenCalledWith('p2', {
          model: 'adult',
          revision: 2,
          answers: { ...REQUIRED_ANSWERS, occupation: 'Diretora' },
        }),
      )
    })

    it('AC-9 · without the required answers, lists the ones of the model', async () => {
      // Arrange
      const { user } = render('/anamnesis?model=adult&section=12')

      // Act
      await user.click(await screen.findByRole('button', { name: 'Finalizar anamnese' }))

      // Assert
      const missing = within(await screen.findByRole('alert')).getAllByRole('button')
      expect(missing.map((item) => item.textContent)).toEqual(['Data da entrevista', 'O que motivou a busca por atendimento?'])
    })

    it('AC-13 · one refused as outdated keeps what was typed', async () => {
      // Arrange
      vi.mocked(anamnesesApi.save).mockRejectedValue(new ApiRequestError(409, ANAMNESIS_MESSAGES.outdated, { message: ANAMNESIS_MESSAGES.outdated }))
      const { user } = render('/anamnesis?model=adult')
      await pageTitle('Anamnese de adulto')
      type(OCCUPATION, 'Professora')

      // Act
      await user.click(button('Próxima'))

      // Assert
      expect(await screen.findByRole('alert')).toHaveTextContent(ANAMNESIS_MESSAGES.outdated)
      expect(screen.getByLabelText(OCCUPATION)).toHaveValue('Professora')
    })

    it('AC-13 · after one refused as outdated, "Trocar modelo" opens what the other tab started', async () => {
      // Arrange
      vi.mocked(anamnesesApi.save).mockRejectedValue(new ApiRequestError(409, ANAMNESIS_MESSAGES.outdated, { message: ANAMNESIS_MESSAGES.outdated }))
      const { user } = render('/anamnesis?model=child_adolescent')
      await pageTitle('Anamnese infantojuvenil')
      type(SCHOOL, 'Escola Azul')
      await user.click(button('Próxima'))
      await screen.findByRole('alert')
      vi.mocked(anamnesesApi.get).mockResolvedValue(ofModel(incomplete({ occupation: 'Professora' }), 'adult'))
      await user.click(screen.getByRole('link', { name: 'Trocar modelo' }))

      // Act
      await user.click(button('Sair sem salvar'))

      // Assert
      expect(await pageTitle('Anamnese de adulto')).toBeInTheDocument()
      expect(screen.getByLabelText(OCCUPATION)).toHaveValue('Professora')
    })

    it('SPEC-009 AC-8 · finishing shows the answers to read, even from an address of the correction', async () => {
      // Arrange
      vi.mocked(anamnesesApi.get).mockResolvedValue(ofModel(incomplete(REQUIRED_ANSWERS), 'adult'))
      const { user } = render('/anamnesis?edit=1')
      await pageTitle('Anamnese de adulto')
      await choose(user, 'Ir para a seção', '12. Fechamento')

      // Act
      await user.click(button('Finalizar anamnese'))

      // Assert
      // Finished, the page only leaves the address of the correction after it is read again
      await waitFor(() => {
        expect(screen.getByText(/^Finalizada em 15\/12\/2026\./)).toBeInTheDocument()
        expect(screen.queryByRole('button', { name: 'Salvar correção' })).not.toBeInTheDocument()
      })
    })

    it.each([
      ['adult', 13],
      ['child_adolescent', 11],
    ])('AC-15 · the %s model has no section %i, and opens the first one', async (model, section) => {
      // Act
      render(`/anamnesis?model=${model}&section=${section}`)

      // Assert
      expect(await screen.findByRole('heading', { name: 'Identificação' })).toBeInTheDocument()
    })
  })

  describe('one already started', () => {
    it.each([
      ['incomplete', ofModel(incomplete(REQUIRED_ANSWERS), 'adult')],
      ['finished', ofModel(finished(), 'adult')],
    ])('AC-10 · %s, it opens in its model, whatever the address says', async (_, anamnesis) => {
      // Arrange
      vi.mocked(anamnesesApi.get).mockResolvedValue(anamnesis)

      // Act
      render('/anamnesis?model=child_adolescent')

      // Assert
      expect(await screen.findByRole('heading', { name: 'Anamnese de adulto' })).toBeInTheDocument()
      expect(screen.getAllByText(OCCUPATION)[0]).toBeInTheDocument()
      expect(screen.queryByText(SCHOOL)).not.toBeInTheDocument()
    })

    it('AC-10 · a version opens in the model of the anamnesis', async () => {
      // Arrange
      vi.spyOn(anamnesesApi, 'version').mockResolvedValue(ofModel(version(1), 'adult'))

      // Act
      render('/anamnesis/versions/1')

      // Assert
      expect(await pageTitle('Anamnese de adulto')).toBeInTheDocument()
      expect(screen.getByText(OCCUPATION)).toBeInTheDocument()
    })

    it.each([
      [ofModel(finished(), 'adult'), 'Anamnese de adulto'],
      [incomplete(), 'Anamnese infantojuvenil'],
      [NOT_STARTED, 'Anamnese'],
    ])('AC-11 · the page of the patient names the model (%#)', async (anamnesis, title) => {
      // Arrange
      vi.mocked(anamnesesApi.get).mockResolvedValue(anamnesis)

      // Act
      render('')

      // Assert
      expect(await screen.findByRole('region', { name: title })).toBeInTheDocument()
    })
  })
})
