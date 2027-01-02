export interface PutObjectInput {
  key: string;
  body: Buffer;
  contentType: string;
}

export interface StorageAdapter {
  put(input: PutObjectInput): Promise<void>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string;
}

export interface LocalStorageOptions {
  rootDirectory: string;
  publicUrl: string;
}

export interface S3StorageOptions {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  forcePathStyle?: boolean;
  publicUrl: string;
}
