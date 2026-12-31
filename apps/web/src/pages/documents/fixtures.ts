import { documentPage, startContent } from '@favo/shared'
import type { DocumentContent, DocumentDefaults, DocumentList, DocumentSummary, DocumentType, MyAccount, PsychologicalDocument } from '@favo/shared'
import { signerOf } from './signer'

export const ACCOUNT: MyAccount = {
  name: 'Helena Prado',
  email: 'helena@exemplo.com',
  crp: '06/123456',
  accountName: 'Helena Prado',
  role: 'owner',
  createdAt: '2026-03-01T12:00:00.000Z',
  termsAcceptedAt: '2026-03-01T12:00:00.000Z',
  termsVersion: '2026-03-01',
  document: null,
  features: { seesPatients: true, subletsRooms: false },
}

export const DEFAULTS: DocumentDefaults = {
  name: 'Mari',
  requestedBy: 'Mari',
  since: '2026-03-09',
  until: '',
  schedule: 'às segundas-feiras, das 09:00 às 09:50',
  place: 'São Paulo',
  meetings: '38',
  duration: '50 minutos',
  demand: 'Medo de dirigir.',
}

export const NO_DOCUMENTS: DocumentList = { documents: [], recordCopy: { latest: null, deliveredOn: null } }

/** Saved at 10:42 in Brasília. */
export function draftOf(type: DocumentType, content: DocumentContent = {}, revision = 1): PsychologicalDocument {
  return {
    id: 'd1',
    type,
    status: 'draft',
    revision,
    savedAt: '2026-12-30T13:42:00.000Z',
    content: { ...startContent(type, DEFAULTS), ...content },
    issuedOn: null,
    page: null,
    delivery: null,
  }
}

export function issuedOf(type: DocumentType, content: DocumentContent = {}): PsychologicalDocument {
  const draft = draftOf(type, content)
  return { ...draft, status: 'issued', issuedOn: '2026-12-30', page: documentPage(type, draft.content, { signer: signerOf(ACCOUNT), date: '2026-12-30' }) }
}

export function summary(changes: Partial<DocumentSummary> = {}): DocumentSummary {
  return {
    id: 'd1',
    type: 'report',
    status: 'draft',
    purpose: '',
    requestedBy: 'Mari',
    startedOn: '2026-12-28',
    issuedOn: null,
    deliveredOn: null,
    ...changes,
  }
}
