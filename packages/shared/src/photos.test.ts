import { describe, expect, it } from 'vitest'
import { PHOTO_MESSAGES, photoAlt, photoSchema } from './photos.js'
import { validate } from './auth.js'

const ROOM = { name: 'Sala 1', placeName: 'Espaço Ipê' }

describe('photoAlt', () => {
  it.each([
    [{ caption: 'Recepção', of: 'place' }, ROOM, 'Recepção, Espaço Ipê'],
    [{ caption: null, of: 'room' }, ROOM, 'Foto da Sala 1, Espaço Ipê'],
    [{ caption: null, of: 'room' }, { ...ROOM, name: 'Consultório 3' }, 'Foto de Consultório 3, Espaço Ipê'],
    [{ caption: null, of: 'place' }, ROOM, 'Foto de Espaço Ipê'],
  ] as const)('AC-13 · %j is "%s"', (photo, room, text) => {
    // Act
    const alt = photoAlt(photo, room)

    // Assert
    expect(alt).toBe(text)
  })
})

describe('photoSchema', () => {
  it.each([
    [{}, null],
    [{ caption: '  ' }, null],
    [{ caption: ' Fachada ' }, 'Fachada'],
    [{ caption: 'a'.repeat(40) }, 'a'.repeat(40)],
  ])('AC-10 · takes %j', (input, caption) => {
    // Act
    const result = validate(photoSchema, input)

    // Assert
    expect(result).toEqual({ success: true, data: { caption } })
  })

  it('AC-10 · refuses 41 characters', () => {
    // Act
    const result = validate(photoSchema, { caption: 'a'.repeat(41) })

    // Assert
    expect(result).toEqual({ success: false, fields: { caption: PHOTO_MESSAGES.caption } })
  })
})

describe('PHOTO_MESSAGES.leftOut', () => {
  it.each([
    [1, '1 foto ficou de fora: o limite é 8.'],
    [4, '4 fotos ficaram de fora: o limite é 8.'],
  ])('AC-8 · says that %i did not fit', (count, text) => {
    // Act
    const message = PHOTO_MESSAGES.leftOut(count)

    // Assert
    expect(message).toBe(text)
  })
})

describe('PHOTO_MESSAGES.notSent', () => {
  it.each([
    [1, 'Sala cadastrada, mas 1 foto não foi enviada.'],
    [3, 'Sala cadastrada, mas 3 fotos não foram enviadas.'],
  ])('AC-4 · says that %i did not go', (count, text) => {
    // Act
    const message = PHOTO_MESSAGES.notSent('Sala cadastrada.', count)

    // Assert
    expect(message).toBe(text)
  })
})
