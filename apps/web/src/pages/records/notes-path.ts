/** The page of the list in the address, 1 when it is not one. */
export function readPage(params: URLSearchParams) {
  const value = params.get('page')
  return value && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1
}

/** `?page=` of the list; the pages of one note carry it too, to go back to where she was. */
export function pageQuery(page: number) {
  return page > 1 ? `?page=${page}` : ''
}

export function notesPath(patientId: string, page = 1) {
  return `/patients/${patientId}/notes${pageQuery(page)}`
}
