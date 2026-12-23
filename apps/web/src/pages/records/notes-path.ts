import { FIRST_PAGE, positionQuery, type ListPosition } from '@/lib/page-param'

export function notesPath(patientId: string, position: ListPosition = FIRST_PAGE) {
  return `/patients/${patientId}/notes${positionQuery(position)}`
}
