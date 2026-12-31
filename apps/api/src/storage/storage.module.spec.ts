import { ConfigService } from '@nestjs/config'
import { mkdtemp, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DiskStorageService } from './disk-storage.service'
import { createStorageService } from './storage.module'

describe('createStorageService', () => {
  it('uses the disk when FILES_DRIVER is not set', () => {
    // Act
    const storage = createStorageService(new ConfigService({}))

    // Assert
    expect(storage).toBeInstanceOf(DiskStorageService)
  })

  it.each([
    [{ FILES_DRIVER: 'ftp' }, 'Unknown FILES_DRIVER: ftp'],
    [{ NODE_ENV: 'production' }, 'FILES_DRIVER=disk is not for production'],
  ])('refuses %j', (values, message) => {
    // Act
    const create = () => createStorageService(new ConfigService(values))

    // Assert
    expect(create).toThrow(message)
  })
})

describe('DiskStorageService', () => {
  let folder: string
  let storage: DiskStorageService

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'favo-storage-'))
    storage = new DiskStorageService(join(folder, 'files'))
  })

  it('gives back what was stored, and leaves nothing else in the folder', async () => {
    // Act
    await storage.put('um-small', Buffer.from('foto'))

    // Assert
    expect(await storage.get('um-small')).toEqual(Buffer.from('foto'))
    expect(await readdir(join(folder, 'files'))).toEqual(['um-small'])
  })

  it('has nothing after it is deleted, also twice', async () => {
    // Arrange
    await storage.put('um-small', Buffer.from('foto'))
    await storage.delete('um-small')

    // Act
    await storage.delete('um-small')

    // Assert
    expect(await storage.get('um-small')).toBeNull()
  })

  it('refuses a key that is a path', async () => {
    // Act
    const reading = storage.get('../segredo')

    // Assert
    await expect(reading).rejects.toThrow('Not the key of a file')
  })
})
