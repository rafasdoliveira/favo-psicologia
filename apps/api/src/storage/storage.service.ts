/**
 * Where the files people send are kept, each by a random key; the provider is chosen by FILES_DRIVER in the storage module
 * (ADR-031). Nothing else knows where a file is.
 */
export abstract class StorageService {
  abstract put(key: string, bytes: Buffer): Promise<void>
  /** Null when there is none. */
  abstract get(key: string): Promise<Buffer | null>
  /** One that does not exist is not a failure. */
  abstract delete(key: string): Promise<void>
}
