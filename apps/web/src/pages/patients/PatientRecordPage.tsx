import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AUTH_MESSAGES, formatCpf, formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { Patient } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  buttonStyles,
} from '@/components/ui/index'
import { useSetPatientActive } from '@/hooks/mutations/usePatientMutations'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useNotice } from '@/hooks/useNotice'
import { ApiRequestError } from '@/lib/api'
import { PatientFinances } from '@/pages/finances/PatientFinances'
import { PatientAnamnesis } from '@/pages/records/PatientAnamnesis'
import { PatientProgressNotes } from '@/pages/records/PatientProgressNotes'
import { formatDate, phoneOrDash, years } from './format'

const OUTLINE = buttonStyles({ variant: 'outline' })
const PRIMARY = buttonStyles()

const backLink = (
  <Link to="/patients" className="text-sm text-primary hover:underline">
    Voltar para pacientes
  </Link>
)

/** `/patients/:id`: the record of one patient (SPEC-004). */
export function PatientRecordPage() {
  const { id = '' } = useParams()
  // Left by the registration, the edit or the anamnesis
  const [notice, setNotice] = useNotice()

  const patient = usePatientQuery(id)
  const setActive = useSetPatientActive(id)
  const [actionError, setActionError] = useState('')

  if (patient.isPending) return <p className="text-sm text-muted">Carregando...</p>
  if (!patient.data) {
    const notFound = patient.error instanceof ApiRequestError && patient.error.status === 404
    return (
      <div className="space-y-3">
        {notFound ? <FormAlert>{PATIENT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void patient.refetch()} />}
        {backLink}
      </div>
    )
  }

  const changeStatus = (active: boolean) => {
    setActionError('')
    setActive.mutate(active, {
      onSuccess: () => setNotice(active ? PATIENT_MESSAGES.reactivated : PATIENT_MESSAGES.deactivated),
      onError: () => setActionError(AUTH_MESSAGES.unexpected),
    })
  }

  return <PatientRecord patient={patient.data} notice={notice} error={actionError} onChangeStatus={changeStatus} pending={setActive.isPending} />
}

interface RecordProps {
  patient: Patient
  notice?: string
  error: string
  pending: boolean
  onChangeStatus: (active: boolean) => void
}

function PatientRecord({ patient, notice, error, pending, onChangeStatus }: Readonly<RecordProps>) {
  return (
    <div className="space-y-5">
      {backLink}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 break-words text-xl font-semibold text-ink">{patient.displayName}</h1>
        {!patient.active && (
          <span className="rounded bg-subtle px-2 py-0.5 text-xs font-medium text-muted">Inativo</span>
        )}
        <div className="flex flex-wrap gap-3 sm:ml-auto">
          <Link to={`/patients/${patient.id}/edit`} className={OUTLINE}>
            Editar
          </Link>
          {patient.active ? (
            <AlertDialog>
              <AlertDialogTrigger className={OUTLINE} disabled={pending}>
                Marcar como inativo
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Marcar como inativo</AlertDialogTitle>
                  <AlertDialogDescription>{PATIENT_MESSAGES.confirmDeactivate(patient.displayName)}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className={OUTLINE}>Cancelar</AlertDialogCancel>
                  <AlertDialogAction className={PRIMARY} onClick={() => onChangeStatus(false)}>
                    Marcar como inativo
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            <Button variant="outline" onClick={() => onChangeStatus(true)} disabled={pending}>
              Reativar
            </Button>
          )}
        </div>
      </div>
      {notice && <Notice>{notice}</Notice>}
      {error && <FormAlert>{error}</FormAlert>}

      <div className="grid items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="space-y-5 rounded-xl border border-line bg-surface p-4">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-1">
            {patient.socialName && <Item label="Nome civil" value={patient.name} />}
            <Item label="Data de nascimento" value={`${formatDate(patient.birthDate)} (${years(patient.age)})`} />
            <Item label="Telefone" value={phoneOrDash(patient.phone)} />
            <Item label="E-mail" value={patient.email ?? '—'} />
            <Item label="CPF" value={patient.cpf ? formatCpf(patient.cpf) : '—'} />
          </dl>

          <section aria-labelledby="record-guardians" className="space-y-2">
            <h2 id="record-guardians" className="text-sm font-semibold text-ink">
              Responsáveis
            </h2>
            {patient.guardians.length === 0 ? (
              <p className="text-sm text-muted">Nenhum responsável cadastrado.</p>
            ) : (
              <ul className="space-y-1 text-sm text-body">
                {patient.guardians.map((guardian, index) => (
                  <li key={index} className="break-words">
                    {guardian.name} · {guardian.relationship} · {formatPhone(guardian.phone)}
                    {guardian.email && ` · ${guardian.email}`}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="min-w-0 space-y-6">
          <PatientAnamnesis patientId={patient.id} />
          <PatientProgressNotes patientId={patient.id} />
          <PatientFinances patientId={patient.id} />
        </div>
      </div>
    </div>
  )
}

function Item({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="break-words text-ink">{value}</dd>
    </div>
  )
}
