import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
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
import { BackToPatients } from './BackToPatients'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { FIRST_YEAR } from '@/components/ui/calendar'
import { CheckField } from '@/components/ui/check-field'
import { DatePicker } from '@/components/ui/date-picker'
import { LoadFailure } from '@/components/LoadFailure'
import { Button } from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useCreatePatient, useUpdatePatient } from '@/hooks/mutations/usePatientMutations'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { ApiRequestError } from '@/lib/api'

const CANCEL = 'self-center text-sm text-muted hover:underline'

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

/** `/patients/new` and `/patients/:id/edit` (SPEC-004). */
export function PatientFormPage() {
  const { id } = useParams()
  if (!id) return <PatientEditor initial={EMPTY} />
  return <EditPatient id={id} />
}

function EditPatient({ id }: Readonly<{ id: string }>) {
  const patient = usePatientQuery(id)
  if (patient.isPending) return <p className="text-sm text-muted">Carregando...</p>
  // A failure to read it again keeps the form, with what is being typed
  if (!patient.data) {
    const notFound = patient.error instanceof ApiRequestError && patient.error.status === 404
    return notFound ? <FormAlert>{PATIENT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void patient.refetch()} />
  }
  return <PatientEditor id={id} initial={fromPatient(patient.data)} />
}

function PatientEditor({ id, initial }: Readonly<{ id?: string; initial: PatientForm }>) {
  const navigate = useNavigate()
  const create = useCreatePatient()
  const update = useUpdatePatient(id ?? '')
  const [form, setForm] = useState(initial)
  const [fields, setFields] = useState<Fields>({})
  const [formError, setFormError] = useState('')
  const pending = create.isPending || update.isPending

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
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    // Left out when she did not touch it: they may have stopped the reminders meanwhile (SPEC-031, AC-4)
    const { acceptsReminders, ...registration } = form
    const changed = acceptsReminders !== initial.acceptsReminders
    const result = validate(patientSchema, changed ? form : registration)
    if (!result.success) return refuse(result.fields, AUTH_MESSAGES.invalidData)
    refuse({}, '')
    try {
      const saved = id ? await update.mutateAsync(result.data) : await create.mutateAsync(result.data)
      notifySuccess(id ? PATIENT_MESSAGES.updated : PATIENT_MESSAGES.created)
      navigate(`/patients/${saved.id}`)
    } catch (error) {
      if (!(error instanceof ApiRequestError) || error.status === 0 || error.status >= 500) {
        return refuse({}, AUTH_MESSAGES.unexpected)
      }
      const hasFields = Object.keys(error.fields).length > 0
      refuse(error.fields, hasFields ? AUTH_MESSAGES.invalidData : error.message)
    }
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} noValidate className="space-y-6">
      <h1 className="page-title">{id ? 'Editar paciente' : 'Novo paciente'}</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <TextField label="Nome completo" value={form.name} onChange={set('name')} error={fields.name} autoComplete="off" />
        <TextField
          label="Nome social"
          value={form.socialName}
          onChange={set('socialName')}
          error={fields.socialName}
          hint="Opcional. Aparece no lugar do nome completo."
          autoComplete="off"
        />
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
        <TextField label="CPF" mask="cpf" value={form.cpf} onChange={set('cpf')} error={fields.cpf} hint="Opcional." inputMode="numeric" />
      </div>

      <section aria-labelledby="guardians-title" className="space-y-3">
        <h2 id="guardians-title" className="text-sm font-semibold text-ink">
          Responsáveis
        </h2>
        {fields.guardians && <p className="text-sm text-danger">{fields.guardians}</p>}
        {form.guardians.map((guardian, index) => (
          <fieldset key={index} className="space-y-3 rounded-xl border border-line bg-surface p-4">
            <legend className="px-1 text-xs font-medium text-muted">Responsável {index + 1}</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => removeGuardian(index)}
            >
              Remover responsável
            </Button>
          </fieldset>
        ))}
        {form.guardians.length < MAX_GUARDIANS && (
          <Button
            type="button"
            variant="outline"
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

      {formError && <FormAlert>{formError}</FormAlert>}
      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Salvando...' : 'Salvar'}
        </Button>
        {id ? (
          <Link to={`/patients/${id}`} className={CANCEL}>
            Cancelar
          </Link>
        ) : (
          <BackToPatients className={CANCEL}>Cancelar</BackToPatients>
        )}
      </div>
    </form>
  )
}
