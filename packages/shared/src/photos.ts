import { z } from 'zod'

/** The photos of the place and of the rooms (SPEC-036). */
export const PHOTO_MESSAGES = {
  file: 'Use uma foto em JPG, PNG ou WebP.',
  size: 'A foto deve ter até 10 MB.',
  tooMany: 'Você já tem 8 fotos aqui. Remova uma para adicionar outra.',
  caption: 'Use até 40 caracteres no nome da foto.',
  busy: 'Há muitas fotos sendo enviadas. Tente novamente em instantes.',
  notFound: 'Foto não encontrada.',
  noPeople: 'Sem pessoas nas fotos: um paciente poderia ser reconhecido.',
  atOnce: 'As fotos e os nomes são salvos na hora.',
  removed: 'Foto removida.',
  sent: 'Foto enviada.',
  captionSaved: 'Nome salvo.',
  leftOut: (count: number) => `${count === 1 ? '1 foto ficou' : `${count} fotos ficaram`} de fora: o limite é 8.`,
  /** "Sala cadastrada, mas 2 fotos não foram enviadas." */
  notSent: (saved: string, count: number) => `${saved.replace(/\.$/, '')}, mas ${count === 1 ? '1 foto não foi enviada' : `${count} fotos não foram enviadas`}.`,
} as const

export const MAX_PHOTOS = 8
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
export const MAX_CAPTION = 40
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export const PHOTO_SIZES = ['small', 'large'] as const
export type PhotoSize = (typeof PHOTO_SIZES)[number]

export const photoSchema = z.object({
  caption: z
    .string({ error: PHOTO_MESSAGES.caption })
    .nullish()
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || value.length <= MAX_CAPTION, { error: PHOTO_MESSAGES.caption }),
})
export type PhotoInput = z.input<typeof photoSchema>
export type PhotoData = z.output<typeof photoSchema>

/** The addresses are of the API, signed and good for a short time: they need no access token (AC-15). */
export interface Photo extends Record<PhotoSize, string> {
  id: string
  caption: string | null
}

/** One shown to who looks for a room: of the room itself or of the place. */
export interface RoomPhoto extends Photo {
  of: 'room' | 'place'
}

/** "Recepção, Espaço Ipê" or, without a name, "Foto da Sala 1, Espaço Ipê" and "Foto de Espaço Ipê" (AC-13). */
export function photoAlt({ caption, of }: Pick<RoomPhoto, 'caption' | 'of'>, { name, placeName }: { name: string; placeName: string }) {
  if (caption) return `${caption}, ${placeName}`
  if (of === 'place') return `Foto de ${placeName}`
  // Only a name that starts with "Sala" is known to be feminine
  return `Foto ${/^sala\b/i.test(name) ? 'da' : 'de'} ${name}, ${placeName}`
}
