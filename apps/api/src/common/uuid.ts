const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** An id that is not a UUID cannot exist, and the database refuses to compare it. */
export function isUuid(id: string) {
  return UUID.test(id)
}
