import { documentFields, RECORD_PARTS, todayInSaoPaulo } from '@favo/shared'
import type { DocumentType, PsychologicalDocument } from '@favo/shared'
import { randomUUID } from 'node:crypto'
import type { Psychologist } from './psychologist'

/** The routes of the documents of a patient (SPEC-026), as `owner`. */
export function documentsOf(owner: Psychologist, patientId = owner.patientId) {
  const url = `/api/patients/${patientId}/documents`
  const create = (type: DocumentType, content: object = {}, id: string = randomUUID()) => owner.as('post', url).send({ id, type, content })
  const issue = (id: string, revision = 1) => owner.as('post', `${url}/${id}/issue`).send({ revision })
  return {
    url,
    list: () => owner.as('get', url),
    defaults: () => owner.as('get', `${url}/defaults`),
    create,
    get: (id: string) => owner.as('get', `${url}/${id}`),
    save: (id: string, revision: number, content: object) => owner.as('put', `${url}/${id}`).send({ revision, content }),
    issue,
    deliver: (id: string, changes: object = {}) => owner.as('post', `${url}/${id}/delivery`).send(delivery(changes)),
    prepareRecord: (changes: object = {}) => owner.as('post', `${url}/record`).send(recordCopy(changes)),
    /** Written and issued, complete. */
    issued: async (type: DocumentType, changes: object = {}) => {
      const { id } = (await create(type, completeContent(type, changes)).expect(201)).body as PsychologicalDocument
      return (await issue(id).expect(200)).body as PsychologicalDocument
    },
  }
}

export function completeContent(type: DocumentType, changes: object = {}): Record<string, string> {
  const typed: Record<string, string> = { name: 'Maria Oliveira', since: '2026-03-09', until: '', place: 'São Paulo', validity: '30 dias', cid: '' }
  return { ...Object.fromEntries(documentFields(type).map(({ id }) => [id, typed[id] ?? `Exemplo de ${id}`])), ...changes }
}

export function recordCopy(changes: object = {}) {
  return { id: randomUUID(), requestedBy: 'patient', from: null, to: null, parts: [...RECORD_PARTS], ...changes }
}

export function delivery(changes: object = {}) {
  return { date: todayInSaoPaulo(), to: 'patient', name: 'Maria Oliveira', protocolSigned: true, interview: true, interviewReason: null, ...changes }
}
