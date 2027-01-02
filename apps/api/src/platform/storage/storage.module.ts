import { Global, Module } from '@nestjs/common';
import { LocalStorageAdapter, S3StorageAdapter, type StorageAdapter } from '@repo/storage';
import { AppConfig } from '../config/app-config.js';
import { STORAGE_ADAPTER } from './storage.constants.js';
import { StorageService } from './storage.service.js';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_ADAPTER,
      inject: [AppConfig],
      useFactory: ({ storage }: AppConfig): StorageAdapter =>
        storage.driver === 's3'
          ? new S3StorageAdapter({
              // env validation guarantees these when the driver is s3
              bucket: storage.s3.bucket as string,
              region: storage.s3.region,
              endpoint: storage.s3.endpoint,
              accessKeyId: storage.s3.accessKeyId as string,
              secretAccessKey: storage.s3.secretAccessKey as string,
              forcePathStyle: storage.s3.forcePathStyle,
              publicUrl: storage.publicUrl,
            })
          : new LocalStorageAdapter({
              rootDirectory: storage.localRoot,
              publicUrl: storage.publicUrl,
            }),
    },
    StorageService,
  ],
  exports: [StorageService],
})
export class StorageModule {}
