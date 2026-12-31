import { DOCUMENT_MODELS, type DocumentType } from './document-models.js'
import { isRealDate } from './appointments.js'
import { searchKey } from './patients.js'

/** The text of each field by its id, a marked checkbox as "yes". Clinical content. */
export type DocumentContent = Record<string, string>

export interface DocumentSection {
  /** Null in what is not written in parts. */
  title: string | null
  blocks: { label: string | null; text: string }[]
}

/** A document as it is read and printed: stored when it is issued, and never made again. */
export interface DocumentPage {
  title: string
  /** Under the title, in a copy of the record (SPEC-027): its period and when it was made. */
  subtitle?: string
  sections: DocumentSection[]
  place: string | null
  /** YYYY-MM-DD, in Brasília */
  date: string
  signer: DocumentSigner
}

export interface DocumentSigner {
  name: string
  crp: string
}

/** What was not filled in yet, in a preview. */
const BLANK = '_____'

const longDate = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "9 de março de 2026" */
export function writtenDate(date: string) {
  return isRealDate(date) ? longDate.format(new Date(`${date}T00:00:00Z`)) : BLANK
}

/** "São Paulo, 30 de dezembro de 2026." */
export function placeAndDate({ place, date }: Pick<DocumentPage, 'place' | 'date'>) {
  const written = writtenDate(date)
  return place === null ? `${written.charAt(0).toUpperCase()}${written.slice(1)}.` : `${place || BLANK}, ${written}.`
}

const sentence = (text: string) => text.trim().replace(/[.\s]+$/, '')

/** To go on inside a sentence: "Comprovação junto à empresa" as "comprovação junto à empresa", but not "INSS". */
function inside(text: string) {
  const value = sentence(text)
  if (!value) return BLANK
  return /^\p{Lu}(?!\p{Lu})/u.test(value) ? value.charAt(0).toLowerCase() + value.slice(1) : value
}

/** The text of a document, for the preview of the screen and for what is stored when it is issued (SPEC-026). */
export function documentPage(type: DocumentType, content: DocumentContent, { signer, date }: { signer: DocumentSigner; date: string }): DocumentPage {
  const field = (id: string) => content[id]?.trim() ?? ''
  const filled = (id: string) => sentence(field(id)) || BLANK
  // "a pedido da própria pessoa", without assuming the gender of who is in care
  const asker = () => (field('name') && searchKey(field('requestedBy')) === searchKey(field('name')) ? 'da própria pessoa' : `de ${filled('requestedBy')}`)
  const author = `Autoria: ${signer.name}, CRP ${signer.crp}.`
  const { name: title, parts } = DOCUMENT_MODELS[type]

  const declaration = () => {
    const [since, until] = [field('since'), field('until')]
    const care = () => {
      if (!until) return `está em acompanhamento psicológico desde ${writtenDate(since)}`
      if (until === since) return `compareceu a atendimento psicológico em ${writtenDate(since)}`
      return `esteve em acompanhamento psicológico de ${writtenDate(since)} a ${writtenDate(until)}`
    }
    const schedule = field('schedule') && `, ${sentence(field('schedule'))}`
    return [
      `Declaro, para ${inside(field('purpose'))}, que ${filled('name')} ${care()}${schedule}, em ${filled('place')}.`,
      `Esta declaração vale por ${filled('validity')}.`,
    ]
  }
  const certificate = () => {
    // One paragraph whatever was typed, so nothing can be written in between (Resolution CFP 6/2019)
    const condition = sentence(field('condition').replace(/\s+/g, ' ')) || BLANK
    const cid = field('cid') && ` (CID ${sentence(field('cid'))})`
    return [
      `Atesto, a pedido ${asker()} e para ${inside(field('purpose'))}, que ${filled('name')} passou por avaliação psicológica realizada por mim e que foi constatada a seguinte condição: ${condition}${cid}. Este atestado vale por ${filled('validity')} e não pode ser usado para outra finalidade.`,
    ]
  }
  /** What each part says, by its title in the model. */
  const written: Record<string, () => string[]> = {
    Identificação: () =>
      type === 'opinion'
        ? [
            `Assunto: ${filled('subject')}. A pedido ${asker()}. Finalidade: ${filled('purpose')}.`,
            `Autoria: ${signer.name}, ${filled('qualification')}, CRP ${signer.crp}.`,
          ]
        : [`${filled('name')}, a pedido ${asker()}. Finalidade: ${filled('purpose')}.`, author],
    'Descrição da demanda': () => [field('demand')],
    Procedimento: () => [
      `Encontros: ${filled('meetings')}. Duração de cada um: ${filled('duration')}. Pessoas ouvidas: ${filled('heard')}.`,
      field('resources'),
    ],
    Análise: () => [field('analysis')],
    'Conclusão e validade': () => [
      field('conclusion'),
      ...(field('secrecy') ? ['Documento sigiloso, para uso só na finalidade informada.'] : []),
      `O conteúdo deste documento vale por ${filled('validity')}.`,
    ],
    Referências: () => [field('references')],
  }
  const section = (sectionTitle: string | null, paragraphs: string[]): DocumentSection => ({
    title: sectionTitle,
    blocks: paragraphs.map((text) => ({ label: null, text: text || BLANK })),
  })
  const sections = () => {
    if (type === 'declaration') return [section(null, declaration())]
    if (type === 'certificate') return [section(null, certificate())]
    return parts.map((part, index) => section(`${index + 1}. ${part.title === 'Conclusão e validade' ? 'Conclusão' : part.title}`, written[part.title]()))
  }
  return { title, sections: sections(), place: field('place'), date, signer }
}
