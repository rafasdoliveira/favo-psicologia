/** "HP" of "Helena Prado": the first and the last name. */
export function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return (words[0].charAt(0) + (words.length > 1 ? words[words.length - 1].charAt(0) : '')).toUpperCase()
}
