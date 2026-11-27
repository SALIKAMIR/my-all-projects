import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { uuid } from './crypto.js';
import { unavailable } from './errors.js';

export interface StoredFile {
  key: string;
  name: string;
  size: number;
  mime: string;
}

/**
 * Storage abstraction. The local filesystem driver is implemented and used by
 * default. S3-compatible storage is a documented extension point: configuring
 * it without an implementation reports an honest unavailability rather than
 * pretending the object was stored.
 */
export interface StorageDriver {
  name: string;
  save(input: { buffer: Buffer; fileName: string; mime: string }): Promise<StoredFile>;
  resolvePath(key: string): string;
  remove(key: string): Promise<void>;
}

class LocalStorageDriver implements StorageDriver {
  name = 'local';

  async save(input: { buffer: Buffer; fileName: string; mime: string }): Promise<StoredFile> {
    const now = new Date();
    const dir = path.join(
      env.storageDir,
      String(now.getUTCFullYear()),
      String(now.getUTCMonth() + 1).padStart(2, '0'),
    );
    await fs.mkdir(dir, { recursive: true });
    const safeName = input.fileName.replace(/[^\w.\-() ]+/g, '_').slice(-120) || 'file';
    const key = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${uuid()}-${safeName}`;
    await fs.writeFile(path.join(env.storageDir, key), input.buffer);
    return { key, name: input.fileName, size: input.buffer.length, mime: input.mime };
  }

  resolvePath(key: string): string {
    const target = path.resolve(env.storageDir, key);
    const root = path.resolve(env.storageDir);
    if (!target.startsWith(root)) throw unavailable('Invalid storage path');
    return target;
  }

  async remove(key: string): Promise<void> {
    try {
      await fs.unlink(this.resolvePath(key));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') throw error;
    }
  }
}

let driver: StorageDriver | null = null;

export function getStorage(): StorageDriver {
  if (driver) return driver;
  if (env.storageDriver === 'local') {
    driver = new LocalStorageDriver();
    return driver;
  }
  throw unavailable(
    `Storage driver "${env.storageDriver}" is not implemented in this build. Use STORAGE_DRIVER=local.`,
  );
}
