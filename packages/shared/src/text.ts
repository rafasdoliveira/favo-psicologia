/** What PostgreSQL stores of a text: it refuses the null character and half of an emoji, which a paste may bring. */
export function storableText(text: string) {
  return text.replaceAll('\0', '').replace(/\p{Surrogate}/gu, '')
}
