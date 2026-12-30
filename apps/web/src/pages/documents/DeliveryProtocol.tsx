import { formatDateBr } from '@favo/shared'
import type { DocumentPage } from '@favo/shared'

/** Only on paper, on a page of its own, to be signed by who receives the document (SPEC-026, AC-14). */
export function DeliveryProtocol({ page, issuedOn }: Readonly<{ page: DocumentPage; issuedOn: string }>) {
  const { title, signer } = page
  return (
    <section aria-label="Protocolo de entrega" className="hidden break-before-page space-y-8 text-base text-ink print:block">
      <h2 className="text-center text-lg font-bold">Protocolo de entrega</h2>
      <dl className="space-y-2">
        <Line label="Documento" value={title} />
        <Line label="Data de emissão" value={formatDateBr(issuedOn)} />
        <Line label="Emitido por" value={`${signer.name}, CRP ${signer.crp}`} />
      </dl>
      <p>Recebi o documento acima.</p>
      <div className="space-y-10 pt-4">
        {['Nome de quem recebeu', 'Data', 'Assinatura'].map((label) => (
          <p key={label} className="border-t border-ink pt-1 text-sm">
            {label}
          </p>
        ))}
      </div>
    </section>
  )
}

function Line({ label, value }: Readonly<{ label: string; value: string }>) {
  return (
    <div className="flex flex-wrap gap-x-2">
      <dt className="font-semibold">{label}:</dt>
      <dd className="break-words">{value}</dd>
    </div>
  )
}
