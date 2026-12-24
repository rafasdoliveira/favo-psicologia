import { useState, type ChangeEvent, type FormEvent } from 'react'
import { ACCOUNT_MESSAGES, AUTH_MESSAGES, passwordChangeSchema, validate } from '@favo/shared'
import type { PasswordChange } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { NewPasswordField } from '@/components/auth/NewPasswordField'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useChangePassword } from '@/hooks/mutations/useMyAccountMutations'
import { failureOf } from './failure'
import { useFocusAfterSaving } from './useFocusAfterSaving'

const EMPTY: PasswordChange = { currentPassword: '', password: '', confirmation: '' }

/** "Senha": a new one, knowing the current one (SPEC-018, AC-10 to AC-16). */
export function PasswordForm() {
  const change = useChangePassword()
  const [form, setForm] = useState(EMPTY)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const { form: formRef, focusAfter } = useFocusAfterSaving(change.isPending)

  const type = (field: keyof PasswordChange) => (event: ChangeEvent<HTMLInputElement>) => setForm({ ...form, [field]: event.target.value })

  // As in the reset, no password stays on the screen after a refusal
  const refuse = (errors: Record<string, string>, message: string) => {
    setFields(errors)
    setFormError(message)
    setForm(EMPTY)
    focusAfter('refused')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(passwordChangeSchema, form)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    setFields({})
    setFormError('')
    change.mutate(result.data, {
      onSuccess: () => {
        setForm(EMPTY)
        focusAfter('saved')
        notifySuccess(ACCOUNT_MESSAGES.passwordChanged)
      },
      onError: (error) => {
        const failure = failureOf(error)
        refuse(failure.fields, failure.message)
      },
    })
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
      <p className="text-sm text-muted">Ao trocar a senha, você continua neste navegador e sai dos outros.</p>
      <fieldset disabled={change.isPending} className="grid min-w-0 items-start gap-4 lg:grid-cols-3">
        <TextField
          label="Senha atual"
          type="password"
          value={form.currentPassword}
          onChange={type('currentPassword')}
          error={fields.currentPassword}
          autoComplete="current-password"
        />
        <NewPasswordField label="Nova senha" value={form.password} onChange={type('password')} error={fields.password} />
        <TextField
          label="Repita a nova senha"
          type="password"
          value={form.confirmation}
          onChange={type('confirmation')}
          error={fields.confirmation}
          autoComplete="new-password"
        />
      </fieldset>
      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" disabled={change.isPending}>
        {change.isPending ? 'Salvando...' : 'Trocar senha'}
      </Button>
    </form>
  )
}
