import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalStorageAdapter, S3StorageAdapter, type StorageAdapter } from '@repo/storage';
import type { Env } from '../config/env.js';
import { STORAGE_ADAPTER } from './storage.constants.js';
import { StorageService } from './storage.service.js';

@Module({
  providers: [
    {
      provide: STORAGE_ADAPTER,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): StorageAdapter => {
        const driver = config.get('STORAGE_DRIVER', { infer: true });
        const publicUrl = config.get('STORAGE_PUBLIC_URL', { infer: true });

        if (driver === 's3') {
          return new S3StorageAdapter({
            bucket: config.get('S3_BUCKET', { infer: true }),
            region: config.get('S3_REGION', { infer: true }),
            endpoint: config.get('S3_ENDPOINT', { infer: true }),
            accessKeyId: config.get('S3_ACCESS_KEY_ID', { infer: true }),
            secretAccessKey: config.get('S3_SECRET_ACCESS_KEY', { infer: true }),
            forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
            publicUrl,
          });
        }

        return new LocalStorageAdapter({
          rootDirectory: config.get('STORAGE_LOCAL_ROOT', { infer: true }),
          publicUrl,
        });
      },
    },
    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule {}
