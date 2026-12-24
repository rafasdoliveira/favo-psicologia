import { useId, useState } from 'react'
import { ANAMNESIS_MODEL_IDS, ANAMNESIS_MODELS, suggestedAnamnesisModel } from '@favo/shared'
import type { AnamnesisModelId } from '@favo/shared'
import { Button } from '@/components/ui/index'

interface AnamnesisModelChoiceProps {
  age: number
  /** While it is read again whether the anamnesis was started. */
  disabled: boolean
  onChosen: (model: AnamnesisModelId) => void
}

/** Before the first section of a new anamnesis: the questions it will ask (SPEC-019, AC-1). */
export function AnamnesisModelChoice({ age, disabled, onChosen }: Readonly<AnamnesisModelChoiceProps>) {
  const id = useId()
  const [chosen, setChosen] = useState(() => suggestedAnamnesisModel(age))
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onChosen(chosen)
      }}
      className="space-y-5"
    >
      <fieldset className="space-y-3">
        <legend className="text-base font-semibold text-ink">Escolha o modelo da anamnese</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {ANAMNESIS_MODEL_IDS.map((model) => (
            <label
              key={model}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-4 has-[:checked]:border-primary has-[:checked]:bg-primary-soft"
            >
              <input
                type="radio"
                name={id}
                className="mt-1"
                checked={chosen === model}
                aria-labelledby={`${id}-${model}-name`}
                aria-describedby={`${id}-${model}-description`}
                onChange={() => setChosen(model)}
              />
              <span className="space-y-1 text-sm">
                <span id={`${id}-${model}-name`} className="block font-medium text-ink">
                  {ANAMNESIS_MODELS[model].name}
                </span>
                <span id={`${id}-${model}-description`} className="block text-muted">
                  {ANAMNESIS_MODELS[model].description}
                </span>
              </span>
            </label>
          ))}
        </div>
        <p className="text-sm text-muted">O modelo não pode ser trocado depois que as respostas são salvas, o que também acontece ao mudar de seção.</p>
      </fieldset>
      <Button type="submit" disabled={disabled}>
        Começar
      </Button>
    </form>
  )
}
