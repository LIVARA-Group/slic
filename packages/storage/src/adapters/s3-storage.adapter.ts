import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { PutObjectInput, S3StorageOptions, StorageAdapter } from '../storage.types.js';
import { assertStorageKey } from '../storage-key.js';
import { trimTrailingSlashes } from '../utils/trim-trailing-slashes.js';

export class S3StorageAdapter implements StorageAdapter {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicUrl: string;

  constructor(options: S3StorageOptions) {
    this.bucket = options.bucket;
    this.publicUrl = trimTrailingSlashes(options.publicUrl);
    this.client = new S3Client({
      region: options.region,
      ...(options.endpoint ? { endpoint: options.endpoint } : {}),
      forcePathStyle: options.forcePathStyle ?? false,
      ...(options.accessKeyId && options.secretAccessKey
        ? {
            credentials: {
              accessKeyId: options.accessKeyId,
              secretAccessKey: options.secretAccessKey,
            },
          }
        : {}),
    });
  }

  async put(input: PutObjectInput): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: assertStorageKey(input.key),
        Body: input.body,
        ContentType: input.contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: assertStorageKey(key) }),
    );
  }

  getPublicUrl(key: string): string {
    return `${this.publicUrl}/${assertStorageKey(key).split('/').map(encodeURIComponent).join('/')}`;
  }
}
