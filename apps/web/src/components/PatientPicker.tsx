import { useId } from 'react'
import { AUTH_MESSAGES } from '@favo/shared'
import { Combobox } from '@/components/ui/combobox'
import { Label } from '@/components/ui/index'
import type { ChoiceOption } from '@/components/ui/select'
import type { usePatientOptions } from '@/hooks/queries/usePatients'

interface PatientPickerProps {
  id: string
  patients: ReturnType<typeof usePatientOptions>
  value: string
  onChange: (patientId: string) => void
  /** The choices before the patients. */
  before?: ChoiceOption[]
  /** What shows when there is no patient to choose. */
  none?: string
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

/** The patients to choose from, found by part of the name. */
export function PatientPicker({ patients, before = [], none = 'Nenhum paciente ativo. Cadastre em Pacientes.', ...field }: Readonly<PatientPickerProps>) {
  const options = patients.data?.patients.map((patient) => ({ value: patient.id, label: patient.displayName })) ?? []
  return (
    <Combobox
      {...field}
      options={[...before, ...options]}
      placeholder="Escolha o paciente"
      searchLabel="Buscar paciente"
      listLabel="Pacientes"
      empty={notFoundText(patients.data)}
      status={statusText(patients, none)}
    />
  )
}

function statusText({ data, isPending, isError }: PatientPickerProps['patients'], none: string) {
  if (isPending) return 'Carregando...'
  if (isError) return AUTH_MESSAGES.unexpected
  return data.total === 0 ? none : undefined
}

/** Only the first patients are here (#40): one of the others is not said to be missing. */
function notFoundText(list: PatientPickerProps['patients']['data']) {
  const some = list && list.total > list.patients.length
  return some ? `Nenhum paciente encontrado entre os ${list.patients.length} primeiros.` : 'Nenhum paciente encontrado.'
}

interface PatientFilterProps {
  patients: PatientPickerProps['patients']
  patientId: string | null
  onChange: (patientId: string | null) => void
}

/** "Filtrar por paciente", of the schedule and the finances. */
export function PatientFilter({ patients, patientId, onChange }: Readonly<PatientFilterProps>) {
  const id = useId()
  const before = [{ value: '', label: 'Todos os pacientes' }]
  // Without its option, the field would ask to choose over what is already of one patient
  if (patientId && !patients.data?.patients.some((patient) => patient.id === patientId)) {
    before.push({ value: patientId, label: 'Paciente selecionado' })
  }
  return (
    <>
      <Label htmlFor={id}>Filtrar por paciente</Label>
      <PatientPicker id={id} patients={patients} before={before} none="Nenhum paciente cadastrado." value={patientId ?? ''} onChange={(chosen) => onChange(chosen || null)} />
    </>
  )
}
