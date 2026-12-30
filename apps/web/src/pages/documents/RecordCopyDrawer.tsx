import { useId, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  addMonths,
  ADULT_AGE,
  RECIPIENT_LABELS,
  RECORD_COPY_MESSAGES,
  RECORD_PART_LABELS,
  RECORD_PARTS,
  RECORD_REQUESTERS,
  recordCopySchema,
  todayInSaoPaulo,
  validate,
} from '@favo/shared'
import type { Patient, RecordPart, RecordRequester } from '@favo/shared'
import { DatePicker } from '@/components/ui/date-picker'
import { Drawer, DrawerBody } from '@/components/ui/drawer'
import { Select } from '@/components/ui/select'
import { notifySuccess } from '@/components/ui/sonner'
import { usePrepareRecord } from '@/hooks/mutations/useDocumentMutations'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { useDrawerExit } from '@/hooks/useDrawerRoute'
import { CheckField } from '@/components/ui/check-field'
import { FormShell, optionsOf, useSaveForm } from '@/pages/care/form-shell'
import { DrawerLoading } from '@/pages/records/DrawerLoading'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { documentPath, documentsPath } from './document-paths'

const PERIODS = ['all', 'year', 'dates'] as const
type Period = (typeof PERIODS)[number]
const PERIOD_LABELS: Record<Period, string> = { all: 'Completo', year: 'Últimos 12 meses', dates: 'Escolher datas' }

interface CopyForm {
  requestedBy: RecordRequester
  period: Period
  from: string
  to: string
  parts: RecordPart[]
}

function periodOf({ period, from, to }: CopyForm) {
  const today = todayInSaoPaulo()
  if (period === 'all') return { from: null, to: null }
  // A date left empty is said to be missing, not taken as "everything"
  return period === 'year' ? { from: addMonths(today, -12), to: today } : { from: from || '-', to: to || '-' }
}

/** `/patients/:id/documents/record`, over the documents (SPEC-027, AC-1 to AC-4). */
export function RecordCopyDrawer() {
  const { id = '' } = useParams()
  const patient = usePatientQuery(id)
  const { close, leaveTo } = useDrawerExit(documentsPath(id))
  return (
    <Drawer title="Preparar prontuário" onClose={close}>
      {patient.data ? (
        <RecordCopyForm patient={patient.data} onMade={(copy) => leaveTo(documentPath(id, copy))} />
      ) : (
        <DrawerBody>
          <DrawerLoading queries={[patient]} />
        </DrawerBody>
      )}
    </Drawer>
  )
}

function RecordCopyForm({ patient, onMade }: Readonly<{ patient: Patient; onMade: (id: string) => void }>) {
  const partsId = useId()
  // The same in every try, so a copy whose answer was lost is not made twice
  const [id] = useState(() => crypto.randomUUID() as string)
  const { form, change, fields, shell } = useSaveForm({
    initial: (): CopyForm => ({
      requestedBy: patient.age < ADULT_AGE && patient.guardians.length > 0 ? 'guardian' : 'patient',
      period: 'all',
      from: '',
      to: todayInSaoPaulo(),
      parts: [...RECORD_PARTS],
    }),
    check: (typed) => validate(recordCopySchema, { id, requestedBy: typed.requestedBy, parts: typed.parts, ...periodOf(typed) }),
    mutation: usePrepareRecord(patient.id),
    onSaved: () => {
      notifySuccess(RECORD_COPY_MESSAGES.made)
      onMade(id)
    },
  })
  const mark = (part: RecordPart, marked: boolean) => change({ parts: RECORD_PARTS.filter((each) => (each === part ? marked : form.parts.includes(each))) })
  return (
    <FormShell submitLabel="Gerar prontuário" {...shell}>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField label="Pedido por" error={fields.requestedBy}>
          {(props) => (
            <Select {...props} value={form.requestedBy} options={optionsOf(RECORD_REQUESTERS, RECIPIENT_LABELS)} onChange={(requestedBy) => change({ requestedBy })} />
          )}
        </ChoiceField>
        <ChoiceField label="Período" hint="Vale para as evoluções e os documentos." error={form.period === 'dates' ? undefined : fields.to}>
          {(props) => <Select {...props} value={form.period} options={optionsOf(PERIODS, PERIOD_LABELS)} onChange={(period) => change({ period })} />}
        </ChoiceField>
        {form.period === 'dates' && (
          <>
            <ChoiceField label="De" error={form.from ? undefined : fields.to}>
              {(props) => <DatePicker {...props} label="De" value={form.from} max={todayInSaoPaulo()} onChange={(from) => change({ from })} />}
            </ChoiceField>
            <ChoiceField label="Até" error={form.from ? fields.to : undefined}>
              {(props) => <DatePicker {...props} label="Até" value={form.to} max={todayInSaoPaulo()} onChange={(to) => change({ to })} />}
            </ChoiceField>
          </>
        )}
      </div>
      <fieldset aria-describedby={fields.parts ? partsId : undefined} className="min-w-0">
        <legend className="text-sm font-semibold text-ink">O que entra</legend>
        {RECORD_PARTS.map((part) => (
          <CheckField key={part} label={RECORD_PART_LABELS[part]} checked={form.parts.includes(part)} onChange={(marked) => mark(part, marked)} />
        ))}
        {fields.parts && (
          <p id={partsId} className="text-xs text-danger">
            {fields.parts}
          </p>
        )}
      </fieldset>
      <div className="space-y-1 rounded-xl bg-warning-soft p-4 text-sm text-body">
        <p className="text-base font-bold text-warning">O que não entra</p>
        <p>Materiais e resultados de testes psicológicos ficam em pasta separada, só sua.</p>
      </div>
    </FormShell>
  )
}
