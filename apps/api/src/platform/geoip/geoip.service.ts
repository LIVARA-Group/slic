import path from 'node:path';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import maxmind, { type CityResponse } from 'maxmind';
import { AppConfig } from '../config/app-config.js';

@Injectable()
export class GeoIpService implements OnModuleInit {
  private readonly logger = new Logger(GeoIpService.name);

  private reader?: Awaited<ReturnType<typeof maxmind.open<CityResponse>>>;

  constructor(private readonly config: AppConfig) {}

  /** The database ships inside the image; a missing file only disables locations. */
  async onModuleInit() {
    try {
      this.reader = await maxmind.open<CityResponse>(path.resolve(this.config.geoipDatabasePath));
    } catch (error) {
      this.logger.warn(`GeoIP disabled: ${String(error)}`);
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
