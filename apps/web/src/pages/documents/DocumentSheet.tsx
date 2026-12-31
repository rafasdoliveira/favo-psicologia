import { placeAndDate } from '@favo/shared'
import type { DocumentPage } from '@favo/shared'

/** The document as it is read and printed; the preview and what was issued look the same (SPEC-026, AC-2, AC-9). */
export function DocumentSheet({ page }: Readonly<{ page: DocumentPage }>) {
  const { title, subtitle, sections, signer } = page
  return (
    <article aria-label={title} className="space-y-5 rounded-xl border border-line bg-surface p-5 text-base text-ink sm:p-8 print:border-0 print:p-0">
      <div className="text-center">
        <h2 className="text-lg font-bold">{title}</h2>
        {/* On the screen it is under the title of the page */}
        {subtitle && <p className="hidden text-sm print:block">{subtitle}</p>}
      </div>
      {sections.map((section, index) => (
        <section key={index} className="space-y-2">
          {section.title && <h3 className="break-after-avoid font-semibold">{section.title}</h3>}
          {section.blocks.map((block, position) => (
            <div key={position}>
              {block.label && <p className="break-after-avoid text-sm font-semibold">{block.label}</p>}
              <p className="max-w-[75ch] whitespace-pre-wrap break-words">{block.text}</p>
            </div>
          ))}
        </section>
      ))}
      <div className="break-inside-avoid space-y-10 pt-2">
        <p>{placeAndDate(page)}</p>
        <div className="mx-auto max-w-xs border-t border-ink pt-2 text-center">
          <p className="break-words font-semibold">{signer.name}</p>
          <p className="text-sm">CRP {signer.crp}</p>
        </div>
      </div>
    </article>
  )
}
