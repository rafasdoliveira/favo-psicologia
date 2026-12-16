import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AUTH_MESSAGES, formatCpf, formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { Patient } from '@favo/shared'
import { FormAlert, Notice } from '@/components/auth/AuthLayout'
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
} from '@/components/ui/index'
import { useSetPatientActive } from '@/hooks/mutations/usePatientMutations'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { ApiRequestError } from '@/lib/api'
import { PatientFinances } from '@/pages/finances/PatientFinances'
import { PatientAnamnesis } from '@/pages/records/PatientAnamnesis'
import { formatDate, phoneOrDash, years } from './format'

const OUTLINE =
  'rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50'
const PRIMARY = 'rounded-lg bg-verde px-4 py-2 text-sm font-medium text-white hover:bg-verde-escuro'

const backLink = (
  <Link to="/patients" className="text-sm text-verde hover:underline">
    Voltar para pacientes
  </Link>
)

/** `/patients/:id`: the record of one patient (SPEC-004). */
export function PatientRecordPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  // The registration or the edit leaves its message; kept once and taken out of the history, which a reload would show again
  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice)
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  const patient = usePatientQuery(id)
  const setActive = useSetPatientActive(id)
  const [actionError, setActionError] = useState('')

  if (patient.isPending) return <p className="text-sm text-slate-500">Carregando...</p>
  if (patient.isError) {
    const notFound = patient.error instanceof ApiRequestError && patient.error.status === 404
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        <FormAlert>{notFound ? PATIENT_MESSAGES.notFound : AUTH_MESSAGES.unexpected}</FormAlert>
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
    <div className="mx-auto max-w-2xl space-y-5">
      {backLink}
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold text-slate-900">{patient.displayName}</h1>
        {!patient.active && (
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">Inativo</span>
        )}
      </div>
      {notice && <Notice>{notice}</Notice>}
      {error && <FormAlert>{error}</FormAlert>}

      <dl className="grid gap-x-6 gap-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
        {patient.socialName && <Item label="Nome civil" value={patient.name} />}
        <Item label="Data de nascimento" value={`${formatDate(patient.birthDate)} (${years(patient.age)})`} />
        <Item label="Telefone" value={phoneOrDash(patient.phone)} />
        <Item label="E-mail" value={patient.email ?? '—'} />
        <Item label="CPF" value={patient.cpf ? formatCpf(patient.cpf) : '—'} />
      </dl>

      <section aria-labelledby="record-guardians" className="space-y-2">
        <h2 id="record-guardians" className="text-sm font-semibold text-slate-900">
          Responsáveis
        </h2>
        {patient.guardians.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum responsável cadastrado.</p>
        ) : (
          <ul className="space-y-1 text-sm text-slate-700">
            {patient.guardians.map((guardian, index) => (
              <li key={index}>
                {guardian.name} · {guardian.relationship} · {formatPhone(guardian.phone)}
                {guardian.email && ` · ${guardian.email}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      <PatientAnamnesis patientId={patient.id} />

      <PatientFinances patientId={patient.id} />

      <div className="flex flex-wrap gap-3">
        <Link to={`/patients/${patient.id}/edit`} className="self-center text-sm font-medium text-verde hover:underline">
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
  )
}

function Item({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-slate-900">{value}</dd>
    </div>
  )
}
