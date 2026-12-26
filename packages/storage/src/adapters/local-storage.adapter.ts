import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { LocalStorageOptions, PutObjectInput, StorageAdapter } from '../storage.types.js';
import { assertStorageKey } from '../storage-key.js';
import { trimTrailingSlashes } from '../utils/trim-trailing-slashes.js';

export class LocalStorageAdapter implements StorageAdapter {
  private readonly root: string;
  private readonly publicUrl: string;

  constructor(options: LocalStorageOptions) {
    this.root = resolve(options.rootDirectory);
    this.publicUrl = trimTrailingSlashes(options.publicUrl);
  }

  async put(input: PutObjectInput): Promise<void> {
    const path = this.resolveKey(input.key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, input.body, { flag: 'wx' });
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolveKey(key), { force: true });
  }

  getPublicUrl(key: string): string {
    return `${this.publicUrl}/${assertStorageKey(key).split('/').map(encodeURIComponent).join('/')}`;
  }

  private resolveKey(key: string): string {
    const path = resolve(this.root, assertStorageKey(key));
    if (path !== this.root && !path.startsWith(`${this.root}${sep}`)) {
      throw new Error('Storage key escapes storage root');
    }
    return path;
  }
}
