import { useNavigate, useParams } from 'react-router-dom'
import { ADULT_AGE, deliveryProblems, deliverySchema, DOCUMENT_MESSAGES, interviewOf, RECIPIENT_LABELS, recipientsOf, todayInSaoPaulo, validate } from '@favo/shared'
import type { Patient, PsychologicalDocument, Recipient } from '@favo/shared'
import { FormAlert } from '@/components/auth/AuthLayout'
import { TextField } from '@/components/auth/TextField'
import { DatePicker } from '@/components/ui/date-picker'
import { Textarea } from '@/components/ui/index'
import { Select } from '@/components/ui/select'
import { notifySuccess } from '@/components/ui/sonner'
import { useDeliverDocument } from '@/hooks/mutations/useDocumentMutations'
import { useDocumentQuery } from '@/hooks/queries/useDocuments'
import { usePatientQuery } from '@/hooks/queries/usePatients'
import { CheckField } from '@/pages/care/CheckField'
import { FormShell, optionsOf, useSaveForm } from '@/pages/care/form-shell'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import { RecordLoading } from '@/pages/records/RecordLoading'
import { ChoiceField } from '@/pages/schedule/form-parts'
import { documentPath, documentsPath } from './document-paths'

/** `/patients/:id/documents/:documentId/delivery` (SPEC-026, AC-15 to AC-17). */
export function DeliveryPage() {
  const { id = '', documentId = '' } = useParams()
  const patient = usePatientQuery(id)
  const document = useDocumentQuery(id, documentId)
  if (!patient.data || !document.data) return <RecordLoading patientId={id} queries={[patient, document]} />
  const { issuedOn, page, delivery } = document.data
  return (
    <PatientPageLayout
      patient={patient.data}
      title="Registrar entrega"
      subtitle={page?.title}
      back={{ to: documentPath(id, documentId), label: 'Voltar para o documento' }}
    >
      {issuedOn && !delivery ? (
        <DeliveryForm patient={patient.data} document={document.data} issuedOn={issuedOn} />
      ) : (
        <FormAlert>{delivery ? DOCUMENT_MESSAGES.alreadyDelivered : DOCUMENT_MESSAGES.notIssued}</FormAlert>
      )}
    </PatientPageLayout>
  )
}

interface DeliveryFormProps {
  patient: Patient
  document: PsychologicalDocument
  issuedOn: string
}

function DeliveryForm({ patient, document, issuedOn }: Readonly<DeliveryFormProps>) {
  const navigate = useNavigate()
  const { type } = document
  const interview = interviewOf(type)
  /** Who is known by the record, for the name not to be typed. */
  const names: Record<Recipient, string> = {
    patient: patient.displayName,
    guardian: patient.guardians[0]?.name ?? '',
    requester: document.content.requestedBy ?? '',
    other: '',
  }
  const usual = () => {
    if (interview === 'none') return 'requester'
    return patient.age < ADULT_AGE && names.guardian ? 'guardian' : 'patient'
  }
  const { form, change, fields, formError, submit, pending } = useSaveForm({
    // The marks start empty: each is stated by who fills them in
    initial: () => ({ date: todayInSaoPaulo(), to: usual() as Recipient, name: names[usual()], protocolSigned: false, interview: false, interviewReason: '' }),
    check: (typed) => {
      const result = validate(deliverySchema, typed)
      if (!result.success) return result
      const problems = deliveryProblems(type, issuedOn, result.data)
      return Object.keys(problems).length > 0 ? { success: false, fields: problems } : result
    },
    mutation: useDeliverDocument(patient.id, document.id),
    onSaved: () => {
      notifySuccess(DOCUMENT_MESSAGES.deliverySaved)
      navigate(documentsPath(patient.id), { replace: true })
    },
  })
  // A name that was typed is not replaced
  const choose = (to: Recipient) => change({ to, ...(form.name === '' || form.name === names[form.to] ? { name: names[to] } : {}) })
  return (
    <FormShell submitLabel="Salvar entrega" pending={pending} formError={formError} onSubmit={submit} onClose={() => navigate(documentPath(patient.id, document.id))}>
      <div className="grid gap-4 sm:grid-cols-2">
        <ChoiceField label="Data da entrega" error={fields.date}>
          {(props) => (
            <DatePicker {...props} label="Data da entrega" value={form.date} max={todayInSaoPaulo()} onChange={(date) => change({ date })} />
          )}
        </ChoiceField>
        <ChoiceField label="Entregue a" error={fields.to}>
          {(props) => <Select {...props} value={form.to} options={optionsOf(recipientsOf(type), RECIPIENT_LABELS)} onChange={choose} />}
        </ChoiceField>
      </div>
      <TextField label="Nome de quem recebeu" value={form.name} error={fields.name} onChange={(event) => change({ name: event.target.value })} />
      <CheckField label="O protocolo foi assinado e está guardado" checked={form.protocolSigned} onChange={(protocolSigned) => change({ protocolSigned })} />
      {interview !== 'none' && (
        <>
          <CheckField label="Houve entrevista devolutiva" checked={form.interview} onChange={(held) => change({ interview: held })} />
          {interview === 'required' && !form.interview && (
            <ChoiceField label="Por que não houve entrevista" error={fields.interviewReason}>
              {(props) => <Textarea {...props} rows={3} value={form.interviewReason} onChange={(event) => change({ interviewReason: event.target.value })} />}
            </ChoiceField>
          )}
          <div className="space-y-1 rounded-lg bg-canvas p-3 text-sm text-body">
            <p className="font-semibold text-ink">Entrevista devolutiva</p>
            <p>Obrigatória para relatório e laudo. Se não for possível, escreva o motivo. Nos outros documentos, é recomendada quando pedida.</p>
          </div>
        </>
      )}
    </FormShell>
  )
}
