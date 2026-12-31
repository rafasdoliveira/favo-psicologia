import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { StorageService } from './storage.service'

const KEY = /^[\w-]+$/

/** In a folder ignored by git: development and tests only. */
export class DiskStorageService extends StorageService {
  private readonly folder: string

  constructor(folder: string) {
    super()
    this.folder = resolve(folder)
  }

  async put(key: string, bytes: Buffer) {
    const path = this.pathOf(key)
    await mkdir(this.folder, { recursive: true })
    // Half a file is never read as one
    await writeFile(`${path}.part`, bytes)
    await rename(`${path}.part`, path)
  }

  async get(key: string) {
    try {
      return await readFile(this.pathOf(key))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  async delete(key: string) {
    await rm(this.pathOf(key), { force: true })
  }

  private pathOf(key: string) {
    if (!KEY.test(key)) throw new Error('Not the key of a file')
    return join(this.folder, key)
  }
}
