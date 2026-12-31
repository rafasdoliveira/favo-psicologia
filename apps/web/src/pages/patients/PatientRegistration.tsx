import { Link, useParams } from 'react-router-dom'
import { formatCpf, formatPhone, saoPauloParts } from '@favo/shared'
import type { Patient } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { formatDate, phoneOrDash, years } from './format'

/** `/patients/:id/registration`: what was registered, to edit (SPEC-022, AC-25). */
export function PatientRegistration() {
  const { id = '' } = useParams()
  const { data: patient } = usePatientQuery(id)
  const edit = useDrawerLink(`/patients/${id}/edit`)
  if (!patient) return null

  return (
    <div className="max-w-[45rem] space-y-6">
      <Registration patient={patient} />
      <Link {...edit} className={buttonStyles({ variant: 'soft' })}>
        Editar
      </Link>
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
