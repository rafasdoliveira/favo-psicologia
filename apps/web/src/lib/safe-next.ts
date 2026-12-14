/** The path to open after the sign-in: only a path of this app, never another site (SPEC-002, AC-9). */
export function safeNext(next: string | null) {
  // Browsers drop tabs and line breaks from URLs and read a backslash as a slash, so "/\t/site" becomes "//site"
  if (!next?.startsWith('/') || hasControlOrBackslash(next)) return '/'
  const url = new URL(next, window.location.origin)
  if (url.origin !== window.location.origin) return '/'
  return url.pathname + url.search + url.hash
}

function hasControlOrBackslash(value: string) {
  return [...value].some((char) => char === '\\' || char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)
}
