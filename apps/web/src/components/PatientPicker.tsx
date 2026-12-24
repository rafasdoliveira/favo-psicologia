import { useId, useState } from 'react'
import { AUTH_MESSAGES } from '@favo/shared'
import { Combobox, matches, type ComboboxOption } from '@/components/ui/combobox'
import { Label } from '@/components/ui/index'
import type { ChoiceOption } from '@/components/ui/select'
import { usePatientOptions, usePatientQuery } from '@/hooks/queries/usePatients'
import { useDebounced } from '@/hooks/useDebounced'

type Patients = ReturnType<typeof usePatientOptions>

interface PatientPickerProps {
  id: string
  /** The first ones; when there are more, the search asks the API (#40). */
  patients: Patients
  status: 'active' | 'all'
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
export function PatientPicker(props: Readonly<PatientPickerProps>) {
  const { patients, status, before = [], none = 'Nenhum paciente ativo. Cadastre em Pacientes.', value, onChange, ...field } = props
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState<ChoiceOption>()
  const search = typed.trim()
  const settled = useDebounced(search)
  const inApi = search !== '' && hasMore(patients.data)
  const asked = inApi && settled === search
  const found = usePatientOptions(status, settled, asked)
  const chosen = useChosenPatient(patients, value, picked)

  const first = toOptions(patients.data)
  const near = first.filter((option) => matches(option, search))
  // What the API found for a search before does not stay: Enter would choose who is no longer being looked for
  const others = toOptions(asked ? found.data : undefined).filter(({ value: id }) => !near.some((option) => option.value === id))
  const known = [...before, ...(chosen ? [chosen] : []), ...first]
  const searched = [...near, ...others]
  const options = inApi ? searched : known

  const loading = inApi && (!asked || found.isPending)
  const failed = asked && found.isError
  return (
    <Combobox
      {...field}
      value={value}
      onChange={(id) => {
        setPicked(options.find((option) => option.value === id))
        onChange(id)
      }}
      options={options}
      chosenLabel={known.find((option) => option.value === value)?.label}
      placeholder="Escolha o paciente"
      searchLabel="Buscar paciente"
      listLabel="Pacientes"
      onSearch={setTyped}
      searched={inApi}
      empty="Nenhum paciente encontrado."
      status={inApi ? searchStatus(found, loading) : listStatus(patients, none)}
      announcement={inApi && !loading && !failed && options.length > 0 ? foundText(options.length) : undefined}
      onRetry={failed ? () => void found.refetch() : undefined}
    />
  )
}

/** The one chosen, when it is not among the first patients: just picked from a search, or asked for by its id when it came in the address. */
function useChosenPatient(patients: Patients, value: string, picked: ChoiceOption | undefined): ChoiceOption | undefined {
  const missing = value !== '' && !patients.data?.patients.some((patient) => patient.id === value)
  const known = picked?.value === value ? picked.label : undefined
  const patient = usePatientQuery(value, missing && !known && !patients.isPending)
  return missing ? { value, label: known ?? patient.data?.displayName ?? 'Paciente selecionado' } : undefined
}

/** Found by the full name too, as in the list of patients, although a social name is the one shown (SPEC-004, AC-5). */
function toOptions(list: Patients['data']): ComboboxOption[] {
  return list?.patients.map((patient) => ({ value: patient.id, label: patient.displayName, otherName: patient.name })) ?? []
}

function hasMore(list: Patients['data']) {
  return list !== undefined && list.total > list.patients.length
}

function listStatus({ data, isPending, isError }: Patients, none: string) {
  if (isPending) return 'Carregando...'
  if (isError) return AUTH_MESSAGES.unexpected
  if (data.total === 0) return none
  return hasMore(data) ? `Mostrando os ${data.patients.length} primeiros. Busque pelo nome para encontrar os outros.` : undefined
}

function searchStatus({ data, isError }: Patients, loading: boolean) {
  if (loading) return 'Carregando...'
  if (isError) return AUTH_MESSAGES.unexpected
  return hasMore(data) ? 'Há mais pacientes com esse nome. Digite mais para encontrar os outros.' : undefined
}

function foundText(count: number) {
  return count === 1 ? '1 paciente encontrado.' : `${count} pacientes encontrados.`
}

const EVERYONE = [{ value: '', label: 'Todos os pacientes' }]

interface PatientFilterProps {
  patients: Patients
  patientId: string | null
  onChange: (patientId: string | null) => void
}

/** "Filtrar por paciente", of the schedule and the finances. */
export function PatientFilter({ patients, patientId, onChange }: Readonly<PatientFilterProps>) {
  const id = useId()
  return (
    <>
      <Label htmlFor={id}>Filtrar por paciente</Label>
      <PatientPicker
        id={id}
        patients={patients}
        status="all"
        before={EVERYONE}
        none="Nenhum paciente cadastrado."
        value={patientId ?? ''}
        onChange={(chosen) => onChange(chosen || null)}
      />
    </>
  )
}
