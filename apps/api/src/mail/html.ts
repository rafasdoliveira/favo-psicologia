const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** A text somebody typed, such as a name, inside the HTML of an e-mail. */
export function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => ENTITIES[character])
}

/** The sender an e-mail shows; the default one is just "Favo". */
export function senderName(name = 'Favo') {
  return name.replace(/["\\<>\p{Cc}]/gu, '')
}
