/** `contains` sends a LIKE pattern: its wildcards in the search are taken as plain text. */
export function literal(text: string) {
  return text.replace(/[\\%_]/g, '\\$&')
}
