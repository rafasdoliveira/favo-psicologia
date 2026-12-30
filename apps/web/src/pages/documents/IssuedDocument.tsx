import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { formatDateBr, interviewOf, issuedText, RECIPIENT_LABELS } from '@favo/shared'
import type { Delivery, DocumentPage, DocumentType, Patient, PsychologicalDocument, StoredDocumentType } from '@favo/shared'
import { buttonStyles } from '@/components/ui/index'
import { usePrintTitle } from '@/hooks/usePrintTitle'
import { PatientPageLayout } from '@/pages/patients/PatientPageLayout'
import { PrintButton } from '@/pages/records/PrintButton'
import { DeliveryProtocol } from './DeliveryProtocol'
import { backToDocuments, documentPath } from './document-paths'
import { DocumentSheet } from './DocumentSheet'

interface IssuedDocumentProps {
  patient: Patient
  document: PsychologicalDocument
  page: DocumentPage
  issuedOn: string
}

/** What was issued, to print with its protocol and to say who received it (SPEC-026, AC-9, AC-14, AC-15; SPEC-027, AC-7). */
export function IssuedDocument({ patient, document, page, issuedOn }: Readonly<IssuedDocumentProps>) {
  const { type, delivery } = document
  usePrintTitle(page.title)
  const title = useRef<HTMLHeadingElement>(null)
  const { state } = useLocation()
  const moved = (state as { moved?: boolean } | null)?.moved === true
  useEffect(() => {
    if (moved) title.current?.focus()
  }, [moved])

  const heading = () => {
    if (type === 'record') return 'Contém dados sigilosos'
    return delivery ? 'Entregue' : 'Falta entregar'
  }
  return (
    <PatientPageLayout
      patient={patient}
      title={type === 'record' ? `Prontuário de ${patient.displayName}` : page.title}
      subtitle={type === 'record' ? page.subtitle : issuedText(type, issuedOn)}
      back={backToDocuments(patient.id)}
      titleRef={title}
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] print:block">
        <DocumentSheet page={page} />
        <section aria-labelledby="document-delivery" className="space-y-3 rounded-xl border border-line bg-surface p-4 text-sm text-body print:hidden">
          <h2 id="document-delivery" className="text-base font-semibold text-ink">
            {heading()}
          </h2>
          {type === 'record' && <p>Entregue só ao paciente ou ao responsável legal.</p>}
          {delivery && <Delivered type={type} delivery={delivery} />}
          {!delivery && type !== 'record' && <p>{HOW_TO_DELIVER[howToDeliver(type)]}</p>}
          <div className="flex flex-wrap gap-3">
            <PrintButton label="Imprimir com protocolo" />
            {!delivery && (
              <Link to={`${documentPath(patient.id, document.id)}/delivery`} className={buttonStyles()}>
                Registrar entrega
              </Link>
            )}
          </div>
        </section>
      </div>
      <DeliveryProtocol page={page} issuedOn={issuedOn} />
    </PatientPageLayout>
  )
}

const HOW_TO_DELIVER = {
  interview: 'Imprima, assine e entregue em uma entrevista devolutiva, com o protocolo.',
  requester: 'Imprima, assine e entregue a quem pediu, com o protocolo.',
  other: 'Imprima, assine e entregue. Quem recebe assina o protocolo.',
}

function howToDeliver(type: DocumentType): keyof typeof HOW_TO_DELIVER {
  const interview = interviewOf(type)
  if (interview === 'required') return 'interview'
  return interview === 'none' ? 'requester' : 'other'
}

function Delivered({ type, delivery }: Readonly<{ type: StoredDocumentType; delivery: Delivery }>) {
  const { date, to, name, protocolSigned, interview, interviewReason } = delivery
  return (
    <div className="space-y-1">
      <p className="break-words">
        Em {formatDateBr(date)}, a {name} ({RECIPIENT_LABELS[to].toLowerCase()}).
      </p>
      <p>{protocolSigned ? 'O protocolo foi assinado e está guardado.' : 'O protocolo não foi assinado.'}</p>
      {interviewOf(type) !== 'none' && <p>{interview ? 'Houve entrevista devolutiva.' : 'Não houve entrevista devolutiva.'}</p>}
      {interviewReason && <p className="whitespace-pre-wrap break-words">Motivo: {interviewReason}</p>}
    </div>
  )
}
