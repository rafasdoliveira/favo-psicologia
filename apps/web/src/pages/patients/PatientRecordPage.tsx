import { Link, useParams } from 'react-router-dom'
import { formatCpf, formatPhone, PATIENT_MESSAGES } from '@favo/shared'
import type { Patient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { LoadFailure } from '@/components/LoadFailure'
import { buttonStyles } from '@/components/ui/index'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { ApiRequestError } from '@/lib/api'
import { PatientCare } from '@/pages/care/PatientCare'
import { PatientDocuments } from '@/pages/documents/PatientDocuments'
import { PatientFinances } from '@/pages/finances/PatientFinances'
import { PatientAnamnesis } from '@/pages/records/PatientAnamnesis'
import { PatientProgressNotes } from '@/pages/records/PatientProgressNotes'
import { BackToPatients } from './BackToPatients'
import { formatDate, phoneOrDash, years } from './format'

const OUTLINE = buttonStyles({ variant: 'outline' })

/** `/patients/:id`: the record of one patient (SPEC-004). */
export function PatientRecordPage() {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)

  if (patient.isPending) return <p className="text-sm text-muted">Carregando...</p>
  if (!patient.data) {
    const notFound = patient.error instanceof ApiRequestError && patient.error.status === 404
    return (
      <div className="space-y-3">
        {notFound ? <FormAlert>{PATIENT_MESSAGES.notFound}</FormAlert> : <LoadFailure onRetry={() => void patient.refetch()} />}
        <BackToPatients />
      </div>
    )
  }

  return <PatientRecord patient={patient.data} />
}

function PatientRecord({ patient }: Readonly<{ patient: Patient }>) {
  return (
    <div className="space-y-5">
      <BackToPatients />
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 break-words page-title">{patient.displayName}</h1>
        {!patient.active && (
          <span className="rounded bg-subtle px-2 py-0.5 text-xs font-medium text-muted">Inativo</span>
        )}
        <div className="flex flex-wrap gap-3 sm:ml-auto">
          <Link to={`/patients/${patient.id}/edit`} className={OUTLINE}>
            Editar
          </Link>
        </div>
      </div>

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
          <PatientCare patientId={patient.id} />
          <PatientAnamnesis patientId={patient.id} />
          <PatientProgressNotes patientId={patient.id} />
          <PatientDocuments patientId={patient.id} />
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
