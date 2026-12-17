import { useId, useRef } from 'react'
import { todayInSaoPaulo, YES_NO_LABELS } from '@favo/shared'
import type { AnamnesisQuestion } from '@favo/shared'
import { Input, Label, Textarea } from '@/components/ui/index'
import { MaskedInput } from '@/components/ui/masked-input'

const INPUT_TYPES = { short: 'text', date: 'date' } as const

interface QuestionFieldProps {
  question: AnamnesisQuestion
  value: string
  error?: string
  onChange: (value: string) => void
}

/** One question of the anamnesis; its help and its error are announced as the description of the field. */
export function QuestionField({ question, value, error, onChange }: Readonly<QuestionFieldProps>) {
  const id = useId()
  const group = useRef<HTMLFieldSetElement>(null)
  const { kind, label, help, required } = question
  const describedBy = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  const props = { id, value, 'aria-required': required, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy }
  const mark = required && (
    <span aria-hidden="true" className="ml-0.5 text-danger">
      *
    </span>
  )
  const description = (
    <>
      {help && (
        <p id={`${id}-help`} className="text-xs text-muted">
          {help}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  )

  if (kind === 'yesNo') {
    return (
      <fieldset ref={group} aria-describedby={describedBy} className="space-y-1.5">
        <legend className="text-sm font-medium text-body">{label}</legend>
        <div className="flex flex-wrap items-center gap-4 text-sm text-body">
          {Object.entries(YES_NO_LABELS).map(([option, text]) => (
            <label key={option} className="flex items-center gap-1.5">
              <input type="radio" name={id} checked={value === option} onChange={() => onChange(option)} />
              {text}
            </label>
          ))}
          {value && (
            <button
              type="button"
              className="text-xs text-muted underline"
              onClick={() => {
                onChange('')
                // The button leaves the page with the answer, and would take the focus along
                group.current?.querySelector('input')?.focus()
              }}
            >
              Limpar resposta
            </button>
          )}
        </div>
        {description}
      </fieldset>
    )
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {mark}
      </Label>
      {kind === 'long' && <Textarea {...props} rows={4} onChange={(event) => onChange(event.target.value)} />}
      {kind === 'phone' && (
        <MaskedInput {...props} name={question.id} type="tel" mask="phone" autoComplete="off" onChange={(event) => onChange(event.target.value)} />
      )}
      {(kind === 'short' || kind === 'date') && (
        <Input
          {...props}
          name={question.id}
          type={INPUT_TYPES[kind]}
          max={kind === 'date' ? todayInSaoPaulo() : undefined}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      {description}
    </div>
  )
}
