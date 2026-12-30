import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import {
  AUTH_MESSAGES,
  formatCpf,
  formatPhone,
  MAX_GUARDIANS,
  PATIENT_MESSAGES,
  patientSchema,
  todayInSaoPaulo,
  validate,
} from '@favo/shared'
import type { Patient } from '@favo/shared'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { FIRST_YEAR } from '@/components/ui/calendar'
import { CheckField } from '@/components/ui/check-field'
import { DatePicker } from '@/components/ui/date-picker'
import { Drawer, DrawerBody, DrawerCancel, DrawerFooter, useDrawerState } from '@/components/ui/drawer'
import { LoadFailure } from '@/components/LoadFailure'
import { Button } from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useCreatePatient, useUpdatePatient } from '@/hooks/mutations/usePatientMutations'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { ApiRequestError } from '@/lib/api'

interface GuardianForm {
  name: string
  relationship: string
  phone: string
  email: string
}

interface PatientForm {
  name: string
  socialName: string
  birthDate: string
  phone: string
  email: string
  cpf: string
  guardians: GuardianForm[]
  acceptsReminders: boolean
}

type Fields = Record<string, string>

const EMPTY: PatientForm = { name: '', socialName: '', birthDate: '', phone: '', email: '', cpf: '', guardians: [], acceptsReminders: false }
const NEW_GUARDIAN: GuardianForm = { name: '', relationship: '', phone: '', email: '' }

function fromPatient(patient: Patient): PatientForm {
  return {
    name: patient.name,
    socialName: patient.socialName ?? '',
    birthDate: patient.birthDate,
    phone: patient.phone ? formatPhone(patient.phone) : '',
    email: patient.email ?? '',
    cpf: patient.cpf ? formatCpf(patient.cpf) : '',
    guardians: patient.guardians.map((guardian) => ({
      ...guardian,
      phone: formatPhone(guardian.phone),
      email: guardian.email ?? '',
    })),
    acceptsReminders: patient.remindersAcceptedAt !== null,
  }
}

/** `/patients/new` and `/patients/:id/edit`, over the page they were opened from (SPEC-004, SPEC-022). */
export function PatientDrawer() {
  const { id } = useParams()
  const registration = `/patients/${id}/registration`
  const { close, leaveTo } = useDrawerExit(id ? registration : '/patients')
  return (
    <Drawer title={id ? 'Editar paciente' : 'Novo paciente'} onClose={close}>
      {id ? <EditPatient id={id} onSaved={close} /> : <PatientEditor initial={EMPTY} onSaved={(saved) => leaveTo(`/patients/${saved}`)} />}
    </Drawer>
  )
}

/** Saved, it closes to the page it was opened from, which may be an anamnesis being filled in. */
function EditPatient({ id, onSaved }: Readonly<{ id: string; onSaved: () => void }>) {
  const patient = usePatientQuery(id)
  // A failure to read it again keeps the form, with what is being typed
  if (patient.data) return <PatientEditor id={id} initial={fromPatient(patient.data)} onSaved={onSaved} />
  const notFound = patient.error instanceof ApiRequestError && patient.error.status === 404
  return (
    <DrawerBody>
      {patient.isPending && <p className="text-sm text-muted">Carregando...</p>}
      {notFound && <FormAlert>{PATIENT_MESSAGES.notFound}</FormAlert>}
      {patient.isError && !notFound && <LoadFailure onRetry={() => void patient.refetch()} />}
    </DrawerBody>
  )
}

interface PatientEditorProps {
  id?: string
  initial: PatientForm
  onSaved: (id: string) => void
}

function PatientEditor({ id, initial: read, onSaved }: Readonly<PatientEditorProps>) {
  const create = useCreatePatient()
  const update = useUpdatePatient(id ?? '')
  // Read again while she types, the patient does not change what is compared
  const [initial] = useState(read)
  const [form, setForm] = useState(initial)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const [refusals, setRefusals] = useState(0)
  const pending = create.isPending || update.isPending
  useDrawerState({ unsaved: JSON.stringify(form) !== JSON.stringify(initial), busy: pending })

  const element = useRef<HTMLFormElement>(null)
  // The patient of an edition may arrive after the drawer opened, with the focus still on the drawer itself
  useEffect(() => {
    if (element.current?.closest('[role="dialog"]') === document.activeElement) element.current?.querySelector('input')?.focus()
  }, [])
  useEffect(() => {
    if (refusals > 0) element.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-refused]')?.focus()
  }, [refusals])

  // A guardian added is filled in next; one removed leaves the focus on the button that adds another
  const addButton = useRef<HTMLButtonElement>(null)
  const guardianCount = form.guardians.length
  const countBefore = useRef(guardianCount)
  useEffect(() => {
    if (guardianCount > countBefore.current) element.current?.querySelector<HTMLElement>('fieldset:last-of-type input')?.focus()
    else if (guardianCount < countBefore.current) addButton.current?.focus()
    countBefore.current = guardianCount
  }, [guardianCount])

  const set = (field: keyof Omit<PatientForm, 'guardians' | 'acceptsReminders'>) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [field]: event.target.value })

  const setGuardian = (index: number, field: keyof GuardianForm) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm({
      ...form,
      guardians: form.guardians.map((guardian, i) => (i === index ? { ...guardian, [field]: event.target.value } : guardian)),
    })

  // The messages of the guardians are keyed by position, which a removal shifts
  const removeGuardian = (index: number) => {
    setForm({ ...form, guardians: form.guardians.filter((_, i) => i !== index) })
    setFields(Object.fromEntries(Object.entries(fields).filter(([key]) => !key.startsWith('guardians.'))))
  }

  const refuse = (errors: Fields, message: string) => {
    setFields(errors)
    setFormError(message)
    setRefusals((count) => count + 1)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const result = validate(patientSchema, form)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    const { acceptsReminders, ...registration } = result.data
    // Left out when she did not touch it: they may have stopped the reminders meanwhile (SPEC-031, AC-4)
    const data = form.acceptsReminders === initial.acceptsReminders ? registration : { ...registration, acceptsReminders }
    setFields({})
    setFormError('')
    try {
      const saved = id ? await update.mutateAsync(data) : await create.mutateAsync(data)
      notifySuccess(id ? PATIENT_MESSAGES.updated : PATIENT_MESSAGES.created)
      onSaved(saved.id)
    } catch (error) {
      if (!(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500) {
        return refuse({}, AUTH_MESSAGES.unexpected)
      }
      const hasFields = Object.keys(error.fields).length > 0
      refuse(error.fields, hasFields ? AUTH_MESSAGES.invalidData : error.message)
    }
  }

  return (
    <form ref={element} onSubmit={(event) => void handleSubmit(event)} noValidate className="flex min-h-0 flex-1 flex-col">
      <DrawerBody>
        <TextField label="Nome completo" value={form.name} onChange={set('name')} error={fields.name} autoComplete="off" />
        <TextField
          label="Nome social"
          value={form.socialName}
          onChange={set('socialName')}
          error={fields.socialName}
          hint="Opcional. Aparece no lugar do nome completo."
          autoComplete="off"
        />
        <div className="grid items-start gap-x-4 gap-y-5 sm:grid-cols-2">
          <ChoiceField label="Data de nascimento" error={fields.birthDate}>
            {(props) => (
              <DatePicker
                {...props}
                label="Data de nascimento"
                value={form.birthDate}
                max={todayInSaoPaulo()}
                firstYear={FIRST_YEAR}
                onChange={(birthDate) => setForm({ ...form, birthDate })}
              />
            )}
          </ChoiceField>
          <TextField label="CPF" mask="cpf" value={form.cpf} onChange={set('cpf')} error={fields.cpf} hint="Opcional." inputMode="numeric" />
          <TextField
            label="Telefone"
            type="tel"
            mask="phone"
            value={form.phone}
            onChange={set('phone')}
            error={fields.phone}
            hint="Com DDD. Opcional para menores de 18 anos."
          />
          <TextField label="E-mail" type="email" value={form.email} onChange={set('email')} error={fields.email} hint="Opcional." />
        </div>

        <section aria-label="Responsáveis" className="space-y-4">
          {fields.guardians && <p id="guardians-error" className="text-sm text-danger">{fields.guardians}</p>}
          {form.guardians.map((guardian, index) => (
            <fieldset key={index} className="relative min-w-0 rounded-xl bg-canvas p-4 pt-14 lg:p-5 lg:pt-14">
              <legend className="absolute left-4 top-4 text-lg font-bold text-ink lg:left-5">Responsável {index + 1}</legend>
              <button
                type="button"
                aria-label={`Remover responsável ${index + 1}`}
                onClick={() => removeGuardian(index)}
                className="absolute right-3 top-3 rounded-lg px-2 py-1.5 text-sm font-semibold text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Remover
              </button>
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <TextField label="Nome" value={guardian.name} onChange={setGuardian(index, 'name')} error={fields[`guardians.${index}.name`]} />
                <TextField
                  label="Parentesco"
                  value={guardian.relationship}
                  onChange={setGuardian(index, 'relationship')}
                  error={fields[`guardians.${index}.relationship`]}
                />
                <TextField
                  label="Telefone"
                  type="tel"
                  mask="phone"
                  value={guardian.phone}
                  onChange={setGuardian(index, 'phone')}
                  error={fields[`guardians.${index}.phone`]}
                />
                <TextField
                  label="E-mail"
                  type="email"
                  value={guardian.email}
                  onChange={setGuardian(index, 'email')}
                  error={fields[`guardians.${index}.email`]}
                  hint="Opcional."
                />
              </div>
            </fieldset>
          ))}
          {form.guardians.length < MAX_GUARDIANS && (
            <Button
              ref={addButton}
              type="button"
              variant="soft"
              data-refused={fields.guardians ? '' : undefined}
              aria-describedby={fields.guardians ? 'guardians-error' : undefined}
              onClick={() => setForm({ ...form, guardians: [...form.guardians, NEW_GUARDIAN] })}
            >
              Adicionar responsável
            </Button>
          )}
        </section>

        <CheckField
          label="Aceita receber lembretes por e-mail"
          checked={form.acceptsReminders}
          onChange={(acceptsReminders) => setForm({ ...form, acceptsReminders })}
          error={fields.acceptsReminders}
        />
      </DrawerBody>
      {/* The key makes each refusal a new text to read, even with the same words */}
      <DrawerFooter alert={formError && <FormAlert key={refusals}>{formError}</FormAlert>}>
        <Button type="submit" disabled={pending}>
          {pending ? 'Salvando...' : 'Salvar'}
        </Button>
        <DrawerCancel disabled={pending} />
      </DrawerFooter>
    </form>
  )
}
