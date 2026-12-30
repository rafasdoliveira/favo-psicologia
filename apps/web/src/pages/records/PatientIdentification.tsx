import { Link } from 'react-router-dom'
import { ADULT_AGE, formatCpf, formatPhone } from '@favo/shared'
import type { Patient } from '@favo/shared'
import { useDrawerLink } from '@/hooks/useDrawerRoute'
import { formatDate, years } from '@/pages/patients/format'

/** What the anamnesis takes from the patient's record instead of asking again (SPEC-009, AC-2). */
export function PatientIdentification({ patient, editable = false }: Readonly<{ patient: Patient; editable?: boolean }>) {
  const edit = useDrawerLink(`/patients/${patient.id}/edit`)
  const guardians = patient.guardians.map(({ name, relationship, phone }) => `${name} · ${relationship} · ${formatPhone(phone)}`)
  const showGuardians = guardians.length > 0 || patient.age < ADULT_AGE
  const items = [
    ['Nome completo', patient.name],
    ['Data de nascimento', `${formatDate(patient.birthDate)} (${years(patient.age)})`],
    ['CPF', patient.cpf ? formatCpf(patient.cpf) : '—'],
    ...(showGuardians ? [['Responsáveis', guardians.join('\n') || 'Nenhum responsável cadastrado.']] : []),
  ]
  return (
    <div className="space-y-3 rounded-xl border border-line bg-canvas p-4 text-sm">
      <dl className={`grid gap-x-6 gap-y-3 sm:grid-cols-2 print:grid-cols-2 ${showGuardians ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {items.map(([label, value]) => (
          // The paper, which leaves the system, goes without the CPF (SPEC-010, AC-14)
          <div key={label} className={label === 'CPF' ? 'print:hidden' : undefined}>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="whitespace-pre-line text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      {editable && (
        <Link {...edit} className="text-link hover:underline">
          Editar dados do paciente
        </Link>
      )}
    </div>
  )
}
