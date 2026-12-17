import { pageQuery } from '@/lib/page-param'

export function notesPath(patientId: string, page = 1) {
  return `/patients/${patientId}/notes${pageQuery(page)}`
}
