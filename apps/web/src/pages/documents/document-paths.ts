export const documentsPath = (patientId: string) => `/patients/${patientId}/documents`
export const documentPath = (patientId: string, id: string) => `${documentsPath(patientId)}/${id}`
export const newDocumentPath = (patientId: string) => `${documentsPath(patientId)}/new`

/** The way back of the pages of one document. */
export const backToDocuments = (patientId: string) => ({ to: documentsPath(patientId), label: 'Voltar para os documentos' })
