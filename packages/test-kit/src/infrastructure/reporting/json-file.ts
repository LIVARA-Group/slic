import { randomUUID } from 'node:crypto';
import { access, link, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export class ArtifactExistsError extends Error {
  constructor(readonly filePath: string) {
    super(`Refusing to overwrite existing artifact: ${filePath}`);
    this.name = 'ArtifactExistsError';
  }
}

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String(error.code)
    : undefined;
}

export interface WriteJsonOptions {
  /** Replace an existing file. Default false: benchmark artifacts are evidence and are never silently overwritten. */
  overwrite?: boolean;
}

/**
 * Writes pretty JSON so that readers never observe a partial file: the content
 * goes to a temporary file first and is then published atomically. Without
 * `overwrite`, an existing file is never replaced (hard-link publication fails
 * atomically with EEXIST; file systems without hard links fall back to an
 * exclusive create).
 */
export async function writeJsonFile(
  filePath: string,
  value: unknown,
  options: WriteJsonOptions = {},
): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });

  const text = `${JSON.stringify(value, null, 2)}\n`;
  const temporary = `${filePath}.${process.pid}.${randomUUID()}.tmp`;

  await writeFile(temporary, text, { encoding: 'utf8', flag: 'wx' });

  try {
    if (options.overwrite) {
      await rename(temporary, filePath);

      return;
    }

    try {
      await link(temporary, filePath);
    } catch (error) {
      if (errorCode(error) === 'EEXIST') {
        throw new ArtifactExistsError(filePath);
      }

      if (!['EPERM', 'ENOTSUP', 'EXDEV', 'EOPNOTSUPP', 'ENOSYS'].includes(errorCode(error) ?? '')) {
        throw error;
      }

      try {
        await writeFile(filePath, text, { encoding: 'utf8', flag: 'wx' });
      } catch (fallbackError) {
        throw errorCode(fallbackError) === 'EEXIST'
          ? new ArtifactExistsError(filePath)
          : fallbackError;
      }
    }
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

export async function readJsonFile(filePath: string): Promise<unknown> {
  const text = await readFile(filePath, 'utf8');

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Not valid JSON: ${filePath}`);
  }
}

/** Fails before any work is done if one of the planned output paths already exists. */
export async function assertArtifactPathsFree(paths: readonly string[]): Promise<void> {
  for (const path of paths) {
    try {
      await access(path);
    } catch (error) {
      if (errorCode(error) === 'ENOENT') {
        continue;
      }

      throw error;
    }

    throw new ArtifactExistsError(path);
  }
}
