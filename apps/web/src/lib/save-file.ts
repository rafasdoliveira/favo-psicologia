/** Has the browser save the bytes as a file with this name. */
export function saveFile(content: Blob, name: string) {
  const url = URL.createObjectURL(content)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Safari still reads it after the click
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
