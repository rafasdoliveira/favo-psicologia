import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AUTH_MESSAGES, formatCpf, formatPhone, PATIENT_MESSAGES, saoPauloParts } from '@favo/shared'
import type { Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  buttonStyles,
} from '@/components/ui/index'
import { notifySuccess } from '@/components/ui/sonner'
import { useSetPatientActive } from '@/hooks/mutations/usePatientMutations'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { formatDate, phoneOrDash, years } from './format'

/** `/patients/:id/registration`: what was registered, to edit, and whether the patient is active (SPEC-022, AC-25). */
export function PatientRegistration() {
  const { id = '' } = useParams()
  const { data: patient } = usePatientQuery(id)
  const setActive = useSetPatientActive(id)
  const edit = useDrawerLink(`/patients/${id}/edit`)
  const [error, setError] = useState('')
  if (!patient) return null

  const change = (active: boolean) => {
    setError('')
    setActive.mutate(active, {
      onSuccess: () => notifySuccess(active ? PATIENT_MESSAGES.reactivated : PATIENT_MESSAGES.deactivated),
      onError: () => setError(AUTH_MESSAGES.unexpected),
    })
  }

  return (
    <div className="max-w-[45rem] space-y-6">
      <Registration patient={patient} />
      {error && <FormAlert>{error}</FormAlert>}
      <div className="flex flex-wrap gap-3">
        <Link {...edit} className={buttonStyles({ variant: 'soft' })}>
          Editar
        </Link>
        {/* One button for both, so the focus stays on it when the status changes */}
        <StatusButton patient={patient} pending={setActive.isPending} onChange={change} />
      </div>
    </div>
  )
}

function Registration({ patient }: Readonly<{ patient: Patient }>) {
  const guardians = patient.guardians.map(({ name, relationship, phone, email }) =>
    [name, relationship, formatPhone(phone), email].filter(Boolean).join(' · '),
  )
  const items: [string, string[]][] = [
    [patient.socialName ? 'Nome civil' : 'Nome completo', [patient.name]],
    ...(patient.socialName ? ([['Nome social', [patient.socialName]]] as [string, string[]][]) : []),
    ['Data de nascimento', [`${formatDate(patient.birthDate)} (${years(patient.age)})`]],
    ['Telefone', [phoneOrDash(patient.phone)]],
    ['E-mail', [patient.email ?? '—']],
    ['CPF', [patient.cpf ? formatCpf(patient.cpf) : '—']],
    ['Lembretes por e-mail', [patient.remindersAcceptedAt ? `Aceitou em ${formatDate(saoPauloParts(patient.remindersAcceptedAt).date)}` : 'Não aceitou']],
    ['Responsáveis', guardians.length > 0 ? guardians : ['Nenhum responsável cadastrado.']],
  ]
  return (
    <dl className="divide-y divide-line border-b border-line">
      {items.map(([label, values]) => (
        <div key={label} className="grid gap-x-6 gap-y-1 py-4 text-base first:pt-1 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <dt className="text-muted">{label}</dt>
          {values.map((value, index) => (
            <dd key={index} className="min-w-0 break-words font-medium text-ink sm:col-start-2">
              {value}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  )
}

interface StatusButtonProps {
  patient: Patient
  pending: boolean
  onChange: (active: boolean) => void
}

function StatusButton({ patient, pending, onChange }: Readonly<StatusButtonProps>) {
  const [asking, setAsking] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <AlertDialog open={asking} onOpenChange={setAsking}>
      {/* Not a trigger: reactivating asks nothing, and a trigger is read as opening a dialog */}
      <Button ref={button} variant="outline" disabled={pending} onClick={() => (patient.active ? setAsking(true) : onChange(true))}>
        {patient.active ? 'Marcar como inativo' : 'Reativar'}
      </Button>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          button.current?.focus()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>Marcar como inativo</AlertDialogTitle>
          <AlertDialogDescription className="break-words">{PATIENT_MESSAGES.confirmDeactivate(patient.displayName)}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction className={buttonStyles()} onClick={() => onChange(false)}>
            Marcar como inativo
          </AlertDialogAction>
          <AlertDialogCancel className={buttonStyles({ variant: 'outline' })}>Voltar</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
