import { useState, type FormEvent, type ReactNode } from 'react'
import { AUTH_MESSAGES, CARE_MESSAGES } from '@favo/shared'
import type { ValidationResult } from '@favo/shared'
import type { UseMutationResult } from '@tanstack/react-query'
import { FormAlert } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/index'
import { useLeave, useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { type Fields, readFailure } from '@/pages/schedule/form-parts'

const LEAVE = { description: CARE_MESSAGES.leave, stay: 'Continuar escrevendo' }

interface SaveFormOptions<Form, Data> {
  initial: () => Form
  check: (form: Form) => ValidationResult<Data>
  mutation: UseMutationResult<unknown, Error, Data>
  onSaved: () => void
}

/** What a form of the record has in common: what was typed, the refusals and the question when leaving. */
export function useSaveForm<Form extends object, Data>({ initial, check, mutation, onSaved }: SaveFormOptions<Form, Data>) {
  const [first] = useState(initial)
  const [form, setForm] = useState(first)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  useUnsavedChanges(JSON.stringify(form) !== JSON.stringify(first), LEAVE)

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = check(form)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    mutation.mutate(result.data, {
      onSuccess: onSaved,
      onError: (error) => {
        const failure = readFailure(error)
        if ('message' in failure) refuse(failure.fields, failure.message)
      },
    })
  }
  return { form, change: (changes: Partial<Form>) => setForm((current) => ({ ...current, ...changes })), fields, formError, submit, pending: mutation.isPending }
}

interface FormShellProps {
  submitLabel: string
  pending: boolean
  formError: string
  onSubmit: (event: FormEvent) => void
  onClose: () => void
  children: ReactNode
}

export function FormShell({ submitLabel, pending, formError, onSubmit, onClose, children }: Readonly<FormShellProps>) {
  const leave = useLeave()
  return (
    <form onSubmit={onSubmit} noValidate aria-label={submitLabel} className="max-w-3xl space-y-5">
      <fieldset disabled={pending} className="min-w-0 space-y-4">
        {children}
      </fieldset>
      {formError && <FormAlert>{formError}</FormAlert>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Salvando...' : submitLabel}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={() => leave(onClose)}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

/** The labels of a list of values, as the options of a `Select`. */
export function optionsOf<Value extends string>(values: readonly Value[], labels: Record<Value, string>) {
  return values.map((value) => ({ value, label: labels[value] }))
}
