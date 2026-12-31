import { AUTH_MESSAGES, CLINIC_MESSAGES, MAX_PHOTO_BYTES, PHOTO_MESSAGES, SESSION_MESSAGES } from '@favo/shared'
import type { Photo, Room, RoomToRent } from '@favo/shared'
import { Logger } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { crc32 } from 'node:zlib'
import sharp from 'sharp'
import request from 'supertest'
import { StorageService } from '../src/storage/storage.service'
import { platformAdmin } from './support/platform-admin'
import { signedInPsychologist } from './support/psychologist'
import { createTestApp, deleteUsers, TestApp } from './support/test-app'

const FORBIDDEN = 'Você não tem acesso a esta área.'
const HOUR_MS = 60 * 60 * 1000

/** A picture of one color. */
const picture = (width = 1200, height = 800) => sharp({ create: { width, height, channels: 3, background: '#c43760' } })

/** The same small file, whose header says another size. */
function pngOf(png: Buffer, width: number, height: number) {
  const file = Buffer.from(png)
  file.writeUInt32BE(width, 16)
  file.writeUInt32BE(height, 20)
  file.writeUInt32BE(crc32(file.subarray(12, 29)), 29)
  return file
}

// SPEC-036 · Show photos of the place and of the rooms (needs the database from docker-compose.yml)
describe('photos of the place and of the rooms', () => {
  let t: TestApp
  let jpeg: Buffer
  const created: string[] = []

  beforeAll(async () => {
    t = await createTestApp()
    jpeg = await picture().jpeg().toBuffer()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  afterAll(async () => {
    await deleteUsers(t.prisma, created)
    await t.app.close()
  })

  async function clinic() {
    const owner = await signedInPsychologist(t, created)
    const city = `Cidade ${randomUUID().slice(0, 8)}`
    await owner.as('put', '/api/account/features').send({ seesPatients: true, subletsRooms: true }).expect(200)
    await owner.as('put', '/api/clinic/place').send({ name: 'Espaço Ipê', zipCode: '05400000', number: '120', street: 'Rua Exemplo', district: 'Pinheiros', city, state: 'SP', amenities: [] }).expect(200)
    const room = { name: 'Sala 1', seats: 3, hourlyPrice: '45', shiftPrice: null, amenities: [], listed: true, outOfUse: false }
    const roomId = (await owner.as('post', '/api/clinic/rooms').send(room).expect(201)).body.id as string
    const send = (url: string, file: Buffer, { caption, name = 'foto.jpg' }: { caption?: string; name?: string } = {}) => {
      const sent = owner.as('post', url).attach('file', file, name)
      return caption === undefined ? sent : sent.field('caption', caption)
    }
    return {
      ...owner,
      city,
      roomId,
      changeRoom: (changes: object) => owner.as('put', `/api/clinic/rooms/${roomId}`).send({ ...room, ...changes }).expect(200),
      toPlace: (file: Buffer = jpeg, options: { caption?: string; name?: string } = {}) => send('/api/clinic/place/photos', file, options),
      toRoom: (file: Buffer = jpeg, options: { caption?: string; name?: string } = {}, id = roomId) => send(`/api/clinic/rooms/${id}/photos`, file, options),
      ofPlace: async () => (await owner.as('get', '/api/clinic/place').expect(200)).body.photos as Photo[],
      ofRoom: async () => ((await owner.as('get', '/api/clinic/rooms').expect(200)).body.rooms as Room[])[0].photos,
      rename: (id: string, caption: unknown) => owner.as('put', `/api/clinic/photos/${id}`).send({ caption }),
      remove: (id: string) => owner.as('delete', `/api/clinic/photos/${id}`),
    }
  }

  const open = (address: string) => request(t.app.getHttpServer()).get(address)
  /** Photos as if they had been sent, without their files. */
  const stored = (accountId: string, roomId: string | null, count: number) => t.prisma.clinicPhoto.createMany({ data: Array.from({ length: count }, () => ({ accountId, roomId, fileKey: randomUUID() })) })

  describe('sending', () => {
    it('AC-1 · one of the place is stored with its name, and its image opens without a token', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.toPlace(jpeg, { caption: ' Fachada ' })

      // Assert
      expect(response.status).toBe(201)
      expect(response.body).toMatchObject({ id: expect.any(String), caption: 'Fachada' })
      expect(await owner.ofPlace()).toMatchObject([{ id: response.body.id, caption: 'Fachada' }])
      const image = await open(response.body.large).expect(200)
      expect(image.headers['content-type']).toBe('image/webp')
      expect(await sharp(image.body as Buffer).metadata()).toMatchObject({ format: 'webp', width: 1200, height: 800 })
    })

    it('AC-1 · without the place there is nowhere to put it', async () => {
      // Arrange
      const owner = await signedInPsychologist(t, created)
      await owner.as('put', '/api/account/features').send({ seesPatients: true, subletsRooms: true }).expect(200)

      // Act
      const response = await owner.as('post', '/api/clinic/place/photos').attach('file', jpeg, 'foto.jpg')

      // Assert
      expect([response.status, response.body.message]).toEqual([409, CLINIC_MESSAGES.placeFirst])
    })

    it.each([
      ['JPEG', () => picture().jpeg()],
      ['PNG', () => picture().png()],
      ['WebP', () => picture().webp()],
    ])('AC-6 · takes a %s, whatever its name', async (_, make) => {
      // Arrange
      const owner = await clinic()
      const file = await make().toBuffer()

      // Act
      const response = await owner.toRoom(file, { name: 'arquivo.pdf' })

      // Assert
      expect(response.status).toBe(201)
      expect(await owner.ofRoom()).toHaveLength(1)
    })

    it('AC-5 · leaves out where and with what it was taken, and shows it the right way up', async () => {
      // Arrange
      const owner = await clinic()
      const phone = await picture(1000, 500)
        .withExif({ IFD0: { Make: 'Telefone' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 33/1 0/1' } })
        .withMetadata({ orientation: 6 })
        .jpeg()
        .toBuffer()

      // Act
      const { body } = await owner.toRoom(phone).expect(201)

      // Assert
      const [small, large] = await Promise.all([body.small, body.large].map(async (address: string) => sharp((await open(address).expect(200)).body as Buffer).metadata()))
      expect([small.width, small.height, large.width, large.height]).toEqual([320, 640, 500, 1000])
      expect([small.exif, large.exif, small.orientation, large.orientation]).toEqual([undefined, undefined, undefined, undefined])
    })

    it('AC-5 · the larger side goes down to 1600 and to 640', async () => {
      // Arrange
      const owner = await clinic()
      const file = await picture(4000, 3000).jpeg().toBuffer()

      // Act
      const { body } = await owner.toRoom(file).expect(201)

      // Assert
      const widths = await Promise.all([body.small, body.large].map(async (address: string) => (await sharp((await open(address)).body as Buffer).metadata()).width))
      expect(widths).toEqual([640, 1600])
    })

    it.each([
      ['a PDF called foto.jpg', () => Buffer.from('%PDF-1.7 exemplo')],
      ['an SVG', () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>')],
      ['a GIF', () => Buffer.from('GIF89a exemplo de imagem')],
      ['an empty file', () => Buffer.alloc(0)],
      ['a broken JPEG', () => jpeg.subarray(0, 400)],
      ['only the start of a JPEG', () => Buffer.from([0xff, 0xd8, 0xff, 0xe0])],
    ])('AC-6 · refuses %s and stores nothing', async (_, file) => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.toRoom(file())

      // Assert
      expect([response.status, response.body]).toEqual([400, { message: PHOTO_MESSAGES.file }])
      expect(await owner.ofRoom()).toEqual([])
    })

    it('AC-6 · refuses what comes without a file', async () => {
      // Arrange
      const owner = await clinic()

      // Act
      const response = await owner.as('post', '/api/clinic/place/photos').field('caption', 'Fachada')

      // Assert
      expect([response.status, response.body.message]).toEqual([400, PHOTO_MESSAGES.file])
    })

    it('AC-7 · refuses a file over 10 MB', async () => {
      // Arrange
      const owner = await clinic()
      const file = Buffer.concat([jpeg, Buffer.alloc(MAX_PHOTO_BYTES)])

      // Act
      const response = await owner.toRoom(file)

      // Assert
      expect([response.status, response.body]).toEqual([400, { message: PHOTO_MESSAGES.size }])
      expect(await owner.ofRoom()).toEqual([])
    })

    it.each([
      ['more than 50 megapixels', 10_000, 5001],
      ['more than the library itself reads', 20_000, 20_000],
    ])('AC-7 · refuses a small file with %s', async (_, width, height) => {
      // Arrange
      const owner = await clinic()
      const file = pngOf(await picture(10, 10).png().toBuffer(), width, height)

      // Act
      const response = await owner.toRoom(file)

      // Assert
      expect([file.length < MAX_PHOTO_BYTES, response.status, response.body.message]).toEqual([true, 400, PHOTO_MESSAGES.size])
    })

    it('AC-8 · refuses the ninth of a room', async () => {
      // Arrange
      const owner = await clinic()
      await stored(owner.accountId, owner.roomId, 8)

      // Act
      const response = await owner.toRoom()

      // Assert
      expect([response.status, response.body.message]).toEqual([409, PHOTO_MESSAGES.tooMany])
    })

    it('AC-8 · the ones of the place are counted apart', async () => {
      // Arrange
      const owner = await clinic()
      await stored(owner.accountId, owner.roomId, 8)

      // Act
      const response = await owner.toPlace()

      // Assert
      expect(response.status).toBe(201)
    })

    it('AC-8 · two at the same moment with 7 there: only one stays, and the other leaves no file', async () => {
      // Arrange
      const owner = await clinic()
      await stored(owner.accountId, owner.roomId, 7)
      const [put, remove] = [jest.spyOn(t.app.get(StorageService), 'put'), jest.spyOn(t.app.get(StorageService), 'delete')]

      // Act
      const responses = await Promise.all([owner.toRoom(), owner.toRoom()])

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409])
      expect(await owner.ofRoom()).toHaveLength(8)
      expect(put.mock.calls.length - remove.mock.calls.length).toBe(2)
    })

    it('AC-8 · the same with the ones of the place', async () => {
      // Arrange
      const owner = await clinic()
      await stored(owner.accountId, null, 7)

      // Act
      const responses = await Promise.all([owner.toPlace(), owner.toPlace()])

      // Assert
      expect(responses.map(({ status }) => status).sort((a, b) => a - b)).toEqual([201, 409])
      expect(await owner.ofPlace()).toHaveLength(8)
    })

    it('AC-3 · a third one at the same moment is refused before it is read, and the next one goes', async () => {
      // Arrange
      const owner = await clinic()
      const storage = t.app.get(StorageService)
      const put = storage.put.bind(storage)
      let free = () => {}
      const held = new Promise<void>((resolve) => (free = resolve))
      jest.spyOn(storage, 'put').mockImplementation(async (key, bytes) => {
        await held
        return put(key, bytes)
      })
      const all = [owner.toRoom(), owner.toRoom(), owner.toRoom()].map(async (sending) => (await sending).status)
      const first = await Promise.race(all)
      free()
      const statuses = await Promise.all(all)

      // Act
      const next = await owner.toRoom()

      // Assert
      expect([first, statuses.sort((a, b) => a - b), next.status]).toEqual([429, [201, 201, 429], 201])
    })

    it.each([0, 1])('AC-19 · with the storage failing after %i file(s), answers 500 and registers nothing', async (before) => {
      // Arrange
      const owner = await clinic()
      jest.spyOn(Logger.prototype, 'error').mockImplementation()
      const storage = t.app.get(StorageService)
      const original = storage.put.bind(storage)
      const remove = jest.spyOn(storage, 'delete')
      let calls = 0
      const put = jest.spyOn(storage, 'put').mockImplementation((key, bytes) => (calls++ < before ? original(key, bytes) : Promise.reject(new Error('disk full'))))

      // Act
      const response = await owner.toRoom()

      // Assert
      expect([response.status, response.body]).toEqual([500, { message: AUTH_MESSAGES.unexpected }])
      expect(await owner.ofRoom()).toEqual([])
      const [stored, gone] = [put.mock.calls, remove.mock.calls].map((calls) => calls.map(([key]) => key))
      expect(gone).toEqual(expect.arrayContaining(stored))
    })

    it('AC-20 · a failure logs neither the name of the photo, of the file nor an address', async () => {
      // Arrange
      const owner = await clinic()
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation()
      jest.spyOn(t.app.get(StorageService), 'put').mockRejectedValue(new Error('disk full'))

      // Act
      await owner.toRoom(jpeg, { caption: 'Recepção azul', name: 'ferias-da-ana.jpg' }).expect(500)

      // Assert
      expect(log).toHaveBeenCalled()
      expect(JSON.stringify(log.mock.calls)).not.toMatch(/Recepção azul|ferias-da-ana|signature|api\/photos/)
    })
  })

  describe('changing', () => {
    it('AC-10 · changes the name, also to none', async () => {
      // Arrange
      const owner = await clinic()
      const { body } = await owner.toRoom(jpeg, { caption: 'Sala' }).expect(201)
      await owner.rename(body.id, 'Poltronas').expect(200)
      const named = await owner.ofRoom()

      // Act
      const response = await owner.rename(body.id, '')

      // Assert
      expect([named[0].caption, response.body.caption]).toEqual(['Poltronas', null])
    })

    it('AC-10 · a name of more than 40 characters keeps the one it had', async () => {
      // Arrange
      const owner = await clinic()
      const { body } = await owner.toRoom(jpeg, { caption: 'Poltronas' }).expect(201)

      // Act
      const response = await owner.rename(body.id, 'a'.repeat(41))

      // Assert
      expect(response.status).toBe(400)
      expect(response.body.fields).toEqual({ caption: PHOTO_MESSAGES.caption })
      expect(await owner.ofRoom()).toMatchObject([{ caption: 'Poltronas' }])
    })

    it('AC-9 · removed, it leaves the list, the storage and its address', async () => {
      // Arrange
      const owner = await clinic()
      const { body } = await owner.toRoom().expect(201)
      const { fileKey } = await t.prisma.clinicPhoto.findUniqueOrThrow({ where: { id: body.id } })

      // Act
      const response = await owner.remove(body.id)

      // Assert
      expect(response.status).toBe(204)
      expect(await owner.ofRoom()).toEqual([])
      const storage = t.app.get(StorageService)
      expect([await storage.get(`${fileKey}-small`), await storage.get(`${fileKey}-large`)]).toEqual([null, null])
      await open(body.large).expect(404)
    })
  })

  describe('the search', () => {
    it('AC-11 · each room brings its first photo or, without one, the first of the place', async () => {
      // Arrange
      const owner = await clinic()
      const place = (await owner.toPlace(jpeg, { caption: 'Fachada' }).expect(201)).body as Photo
      const marcos = await signedInPsychologist(t, created)
      const found = async () => (await marcos.as('get', '/api/rooms').query({ state: 'SP', city: owner.city }).expect(200)).body.rooms[0].photos
      const before = await found()
      const room = (await owner.toRoom().expect(201)).body as Photo
      await owner.toRoom().expect(201)

      // Act
      const after = await found()

      // Assert
      expect(before).toMatchObject([{ id: place.id, of: 'place' }])
      expect(after).toHaveLength(1)
      expect(after).toMatchObject([{ id: room.id, of: 'room' }])
    })

    it('AC-12 · the page of a room brings the ones of the room and then of the place', async () => {
      // Arrange
      const owner = await clinic()
      await owner.toPlace(jpeg, { caption: 'Fachada' }).expect(201)
      await owner.toRoom(jpeg, { caption: 'Poltronas' }).expect(201)
      const marcos = await signedInPsychologist(t, created)

      // Act
      const response = await marcos.as('get', `/api/rooms/${owner.roomId}`)

      // Assert
      expect((response.body as RoomToRent).photos.map(({ caption, of }) => [caption, of])).toEqual([
        ['Poltronas', 'room'],
        ['Fachada', 'place'],
      ])
      expect(JSON.stringify(response.body)).not.toContain(owner.accountId)
    })

    it('AC-16 · a room out of the search shows its photos only to the clinic', async () => {
      // Arrange
      const owner = await clinic()
      await owner.toRoom().expect(201)
      const marcos = await signedInPsychologist(t, created)
      await owner.changeRoom({ listed: false })

      // Act
      const response = await marcos.as('get', `/api/rooms/${owner.roomId}`)

      // Assert
      expect([response.status, response.body.photos]).toEqual([404, undefined])
      expect(await owner.ofRoom()).toHaveLength(1)
    })

    it('AC-16 · and is not in the search either', async () => {
      // Arrange
      const owner = await clinic()
      await owner.toRoom().expect(201)
      const marcos = await signedInPsychologist(t, created)
      await owner.changeRoom({ listed: false })

      // Act
      const response = await marcos.as('get', `/api/rooms?city=${encodeURIComponent(owner.city)}&state=SP`)

      // Assert
      expect([response.status, response.body.rooms]).toEqual([200, []])
    })
  })

  describe('the address', () => {
    it.each([
      ['another signature', (url: URL) => url.searchParams.set('signature', 'A'.repeat(43))],
      ['no signature', (url: URL) => url.searchParams.delete('signature')],
      ['a later time', (url: URL) => url.searchParams.set('expires', String(Date.now() + 10 * HOUR_MS))],
      ['another size', (url: URL) => (url.pathname = url.pathname.replace('small', 'large'))],
      ['another photo', (url: URL) => (url.pathname = `/api/photos/${randomUUID()}/small`)],
      ['two times', (url: URL) => url.searchParams.append('expires', '1')],
    ])('AC-15 · with %s it is not found', async (_, change) => {
      // Arrange
      const owner = await clinic()
      const { body } = await owner.toRoom().expect(201)
      const url = new URL(body.small, 'http://favo.test')
      change(url)

      // Act
      const response = await open(url.pathname + url.search)

      // Assert
      expect([response.status, response.body]).toEqual([404, { message: PHOTO_MESSAGES.notFound }])
    })

    it('AC-15 · after 1 hour it is not found', async () => {
      // Arrange
      const owner = await clinic()
      const { body } = await owner.toRoom().expect(201)
      const later = Date.now() + HOUR_MS
      jest.spyOn(Date, 'now').mockReturnValue(later)

      // Act
      const response = await open(body.small)

      // Assert
      expect(response.status).toBe(404)
    })
  })

  describe('access', () => {
    it('AC-17 · nothing of another account is changed', async () => {
      // Arrange
      const [owner, other] = [await clinic(), await clinic()]
      const { body } = await owner.toRoom(jpeg, { caption: 'Poltronas' }).expect(201)

      // Act
      const responses = [await other.toRoom(jpeg, {}, owner.roomId), await other.rename(body.id, 'Minha'), await other.remove(body.id), await other.remove('nada')]

      // Assert
      expect(responses.map(({ status, body: { message } }) => [status, message])).toEqual([
        [404, CLINIC_MESSAGES.roomNotFound],
        [404, PHOTO_MESSAGES.notFound],
        [404, PHOTO_MESSAGES.notFound],
        [404, PHOTO_MESSAGES.notFound],
      ])
      expect(await owner.ofRoom()).toMatchObject([{ caption: 'Poltronas' }])
    })

    it('AC-18 · is only for who sublets rooms', async () => {
      // Arrange
      const [marcos, admin] = [await signedInPsychologist(t, created), await platformAdmin(t, created)]
      const id = randomUUID()
      const routes = [['post', '/api/clinic/place/photos'], ['post', `/api/clinic/rooms/${id}/photos`], ['put', `/api/clinic/photos/${id}`], ['delete', `/api/clinic/photos/${id}`]] as const

      // Act
      const responses = []
      for (const who of [marcos, admin]) for (const [method, url] of routes) responses.push(await who.as(method, url))

      // Assert
      expect(responses.map(({ status, body }) => [status, body.message])).toEqual(Array.from({ length: 8 }, () => [403, FORBIDDEN]))
    })

    it('AC-18 · without a valid token, asks to sign in', async () => {
      // Act
      const response = await request(t.app.getHttpServer()).post('/api/clinic/place/photos').attach('file', jpeg, 'foto.jpg')

      // Assert
      expect([response.status, response.body.message]).toEqual([401, SESSION_MESSAGES.signInRequired])
    })
  })
})
