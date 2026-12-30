import type { Patient } from '@favo/shared'

export const documentsPath = (patientId: string) => `/patients/${patientId}/documents`
export const documentPath = (patientId: string, id: string) => `${documentsPath(patientId)}/${id}`
export const newDocumentPath = (patientId: string) => `${documentsPath(patientId)}/new`

/** The way back of the pages of one document. */
export const backToDocuments = ({ id, displayName }: Patient) => ({ to: documentsPath(id), label: `Documentos de ${displayName}` })
