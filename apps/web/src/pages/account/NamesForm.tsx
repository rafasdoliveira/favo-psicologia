import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ACCOUNT_MESSAGES, accountUpdateSchema, AUTH_MESSAGES, formatDateBr, saoPauloParts, validate } from '@favo/shared'
import type { AccountUpdate, MyAccount } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { Button } from '@/components/ui/index'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useUpdateMyAccount } from '@/hooks/mutations/useMyAccountMutations'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { Item } from '@/pages/schedule/form-parts'
import { failureOf } from './failure'
import { useFocusAfterSaving } from './useFocusAfterSaving'

const LEAVE = { description: ACCOUNT_MESSAGES.leave, stay: 'Continuar editando' }

/** "Seus dados": the names, which she corrects, and what only the support changes (SPEC-018, AC-1 to AC-9). */
export function NamesForm({ account }: Readonly<{ account: MyAccount }>) {
  const update = useUpdateMyAccount()
  // Only what she typed: the rest follows the account, which may load again behind the form
  const [typed, setTyped] = useState<Partial<AccountUpdate>>({})
  const [fields, setFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const { form, focusAfter } = useFocusAfterSaving(update.isPending)
  const names = { name: typed.name ?? account.name, accountName: typed.accountName ?? account.accountName }
  useUnsavedChanges(names.name !== account.name || names.accountName !== account.accountName, LEAVE)

  const change = (field: keyof AccountUpdate) => (event: ChangeEvent<HTMLInputElement>) => setTyped({ ...typed, [field]: event.target.value })

  const refuse = (errors: Record<string, string>, message: string) => {
    setFields(errors)
    setFormError(message)
    focusAfter('refused')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(accountUpdateSchema, names)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    setFields({})
    setFormError('')
    update.mutate(result.data, {
      onSuccess: () => {
        setTyped({})
        focusAfter('saved')
        notifySuccess(ACCOUNT_MESSAGES.updated)
      },
      onError: (error) => {
        const failure = failureOf(error)
        refuse(failure.fields, failure.message)
      },
    })
  }

  return (
    <form ref={form} onSubmit={handleSubmit} noValidate className="space-y-4">
      <fieldset disabled={update.isPending} className="grid min-w-0 items-start gap-4 sm:grid-cols-2">
        <TextField label="Nome completo" value={names.name} onChange={change('name')} error={fields.name} autoComplete="name" />
        {account.role === 'owner' && (
          <TextField
            label="Nome da conta"
            value={names.accountName}
            onChange={change('accountName')}
            error={fields.accountName}
            hint="Nome do seu consultório ou clínica."
            autoComplete="organization"
          />
        )}
      </fieldset>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {account.role !== 'owner' && <Item label="Nome da conta" value={account.accountName} />}
        <Item label="CRP" value={account.crp} />
        <Item label="E-mail" value={account.email} />
        <Item label="Conta criada em" value={formatDateBr(saoPauloParts(account.createdAt).date)} />
      </dl>
      <p className="text-sm text-muted">
        Para corrigir o CRP ou o e-mail, abra um chamado no{' '}
        <Link to="/support" className="text-primary underline">
          suporte
        </Link>
        .
      </p>
      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" disabled={update.isPending}>
        {update.isPending ? 'Salvando...' : 'Salvar dados'}
      </Button>
    </form>
  )
}
