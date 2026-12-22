import { Inject, Injectable } from '@nestjs/common';
import type { PutObjectInput, StorageAdapter } from '@repo/storage';
import { STORAGE_ADAPTER } from './storage.constants.js';

@Injectable()
export class StorageService {
  constructor(@Inject(STORAGE_ADAPTER) private readonly adapter: StorageAdapter) {}

  put(input: PutObjectInput): Promise<void> {
    return this.adapter.put(input);
  }

  delete(key: string): Promise<void> {
    return this.adapter.delete(key);
  }

  getPublicUrl(key: string): string {
    return this.adapter.getPublicUrl(key);
  }
}
