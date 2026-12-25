export type StorageUploadUrlOptions = {
  contentType: string
  contentLength: number
  expiresIn?: number
  contentDisposition?: string
}

export type StorageHeadResult = {
  size: number
  contentType?: string
}

export type StorageDownloadUrlOptions = {
  expiresIn?: number
  disposition?: "inline" | "attachment"
  fileName?: string
}

export type StorageCopyOptions = {
  contentType?: string
  contentDisposition?: string
}

export interface StorageProvider {
  getUploadUrl(key: string, opts: StorageUploadUrlOptions): Promise<string>

  head(key: string): Promise<StorageHeadResult | null>

  getDownloadUrl(key: string, opts?: StorageDownloadUrlOptions): Promise<string>

  copy(
    sourceKey: string,
    destinationKey: string,
    opts?: StorageCopyOptions
  ): Promise<void>

  delete(key: string): Promise<void>

  readRange(key: string, start: number, end: number): Promise<Buffer>
}
