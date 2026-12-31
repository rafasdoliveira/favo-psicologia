import { Global, Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DiskStorageService } from './disk-storage.service'
import { StorageService } from './storage.service'

export function createStorageService(config: ConfigService): StorageService {
  const driver = config.get<string>('FILES_DRIVER', 'disk')
  if (driver !== 'disk') throw new Error(`Unknown FILES_DRIVER: ${driver}`)
  // The files would be lost with the server (ADR-031)
  if (config.get<string>('NODE_ENV') === 'production') throw new Error('FILES_DRIVER=disk is not for production')
  return new DiskStorageService(config.get<string>('FILES_DIR', '.files'))
}

@Global()
@Module({
  providers: [{ provide: StorageService, useFactory: createStorageService, inject: [ConfigService] }],
  exports: [StorageService],
})
export class StorageModule {}
