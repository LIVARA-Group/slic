import { createWriteStream } from 'node:fs';
import { access, mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import maxmind, { type CityResponse } from 'maxmind';

@Injectable()
export class GeoIpService implements OnModuleInit {
  private readonly logger = new Logger(GeoIpService.name);

  private reader?: Awaited<ReturnType<typeof maxmind.open<CityResponse>>>;

  private readonly databasePath = path.resolve(process.cwd(), 'data/GeoLite2-City.mmdb');
  private readonly databaseUrl = 'https://cdn.jsdelivr.net/npm/geolite2-city/GeoLite2-City.mmdb.gz';

  async onModuleInit() {
    try {
      await this.ensureDatabase();
      this.reader = await maxmind.open<CityResponse>(this.databasePath);

      this.logger.log('GeoIP database loaded successfully');
    } catch (error) {
      this.logger.error('Failed to initialize GeoIP database', error);
    }
  }

  private async ensureDatabase() {
    await mkdir(path.dirname(this.databasePath), { recursive: true });

    try {
      await access(this.databasePath);
      this.logger.log('Using existing GeoIP database');
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }
    }

    const temporaryPath = `${this.databasePath}.tmp`;

    try {
      const response = await fetch(this.databaseUrl);

      if (!response.ok || !response.body) {
        throw new Error(`GeoIP download failed: ${response.status}`);
      }

      await pipeline(
        Readable.fromWeb(response.body),
        createGunzip(),
        createWriteStream(temporaryPath, { flags: 'wx' }),
      );

      await rename(temporaryPath, this.databasePath);
      this.logger.log('GeoIP database downloaded successfully');
    } catch (error) {
      await rm(temporaryPath, { force: true });
      throw error;
    }
  }

  lookup(ip: string | null) {
    if (!ip || !this.reader) return null;

    const result = this.reader.get(ip);

    if (!result) return null;

    return {
      country: result.country?.names?.en ?? null,
      countryCode: result.country?.iso_code ?? null,
      city: result.city?.names?.en ?? null,
    };
  }
}
