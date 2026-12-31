import { MAX_PHOTO_BYTES, PHOTO_MESSAGES, PHOTO_TYPES } from '@favo/shared'

/** A photo chosen on this device and not stored yet (SPEC-036). */
export interface PickedPhoto {
  key: string
  file: File
  caption: string
  /** Why the API would not take it. */
  error?: string
}

let picks = 0

export function pickedPhotos(files: Iterable<File>): PickedPhoto[] {
  return [...files].map((file) => ({ key: `foto-${++picks}`, file, caption: '', error: problemOf(file) }))
}

/** Said before sending what would be refused; the API checks what is in the file. */
function problemOf({ type, size }: File) {
  if (!(PHOTO_TYPES as readonly string[]).includes(type)) return PHOTO_MESSAGES.file
  return size > MAX_PHOTO_BYTES ? PHOTO_MESSAGES.size : undefined
}
