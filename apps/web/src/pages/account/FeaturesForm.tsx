import { useId, useState, type FormEvent } from 'react'
import { ACCOUNT_FEATURES_MESSAGES, ACCOUNT_MESSAGES, AUTH_MESSAGES, featuresUpdateSchema, isCrp, RECEIPT_MESSAGES, SIGN_UP_MESSAGES, validate } from '@favo/shared'
import type { AccountFeatures, FeaturesUpdate, MyAccount } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { CheckField } from '@/components/ui/check-field'
import { Button } from '@/components/ui/index'
import { LeaveQuestion } from '@/components/ui/leave-question'
import { dismissNotices, notifySuccess } from '@/components/ui/sonner'
import { useSetFeatures } from '@/hooks/mutations/useMyAccountMutations'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { failureOf } from './failure'
import { useFocusAfterSaving } from './useFocusAfterSaving'

/** "Dados fiscais" goes away with the patients, and what was typed there with it. */
const LOSES_FISCAL_DATA = { action: 'Salvar sem os dados fiscais', description: RECEIPT_MESSAGES.fiscalDataLeave, stay: 'Continuar editando' }
const LEAVE = { description: ACCOUNT_MESSAGES.leaveFeatures, stay: 'Continuar editando' }

/** "Como você usa o Favo": what the account does, which chooses the menu (SPEC-032, AC-12 to AC-17). */
export function FeaturesForm({ account, fiscalDataUnsaved }: Readonly<{ account: MyAccount; fiscalDataUnsaved: boolean }>) {
  const update = useSetFeatures()
  // Only what she changed: the rest follows the account, which may load again behind the form
  const [chosen, setChosen] = useState<Partial<AccountFeatures>>({})
  const [crp, setCrp] = useState('')
  const [fields, setFields] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  /** What waits for her answer about the fiscal data. */
  const [asked, setAsked] = useState<FeaturesUpdate | null>(null)
  const { form, focusAfter } = useFocusAfterSaving(update.isPending)
  const noneId = useId()
  const features = { ...account.features, ...chosen }
  const refusedBy = fields.features ? noneId : undefined
  const asksCrp = features.seesPatients && account.crp === null
  const changed = features.seesPatients !== account.features.seesPatients || features.subletsRooms !== account.features.subletsRooms
  useUnsavedChanges(changed, LEAVE)

  const refuse = (errors: Record<string, string>, message: string) => {
    setFields(errors)
    setFormError(message)
    focusAfter('refused')
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    dismissNotices()
    const result = validate(featuresUpdateSchema, { ...features, crp: asksCrp ? crp : null })
    if (!result.success) return refuse({ features: ACCOUNT_FEATURES_MESSAGES.none }, '')
    if (asksCrp && !isCrp(crp.trim())) return refuse({ crp: SIGN_UP_MESSAGES.crp }, AUTH_MESSAGES.invalidData)
    setFields({})
    setFormError('')
    if (fiscalDataUnsaved && !features.seesPatients) return setAsked(result.data)
    save(result.data)
  }

  const save = (input: FeaturesUpdate) => {
    update.mutate(input, {
      onSuccess: () => {
        setChosen({})
        setCrp('')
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
    <form ref={form} onSubmit={handleSubmit} noValidate aria-label="Como você usa o Favo" className="space-y-4">
      <fieldset disabled={update.isPending} className="min-w-0 space-y-4">
        <CheckField
          label="Atendo pacientes"
          refusedBy={refusedBy}
          checked={features.seesPatients}
          onChange={(seesPatients) => setChosen({ ...chosen, seesPatients })}
        />
        {asksCrp && <TextField label="CRP" value={crp} onChange={(event) => setCrp(event.target.value)} error={fields.crp} hint="Ex.: 06/123456" />}
        <CheckField
          label="Alugo salas para outros profissionais"
          refusedBy={refusedBy}
          checked={features.subletsRooms}
          onChange={(subletsRooms) => setChosen({ ...chosen, subletsRooms })}
        />
        {fields.features && (
          <p id={noneId} className="text-xs text-danger">
            {fields.features}
          </p>
        )}
      </fieldset>
      <p className="text-sm text-body">Desligar esconde do menu, mas não apaga nada.</p>
      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" disabled={update.isPending}>
        {update.isPending ? 'Salvando...' : 'Salvar'}
      </Button>
      <LeaveQuestion
        open={asked !== null}
        onOpenChange={(open) => !open && setAsked(null)}
        texts={LOSES_FISCAL_DATA}
        onLeave={() => asked && save(asked)}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          form.current?.querySelector<HTMLElement>('[type="submit"]')?.focus()
        }}
      />
    </form>
  )
}
