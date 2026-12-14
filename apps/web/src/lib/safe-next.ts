/** The path to open after the sign-in: only a path of this app, never another site (SPEC-002, AC-9). */
export function safeNext(next: string | null) {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/'
  return next
}
