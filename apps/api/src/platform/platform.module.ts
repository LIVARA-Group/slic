import { fileURLToPath } from 'node:url';
import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppConfig } from './config/app-config.js';
import { validateEnv } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { GeoIpService } from './geoip/geoip.service.js';
import { EmailModule } from './mail/email.module.js';
import { OutboxService } from './outbox/outbox.service.js';
import { StorageModule } from './storage/storage.module.js';

const envFilePath = fileURLToPath(new URL('../../../../.env', import.meta.url));

@Global()
@Module({
  providers: [AppConfig],
  exports: [AppConfig],
})
class ConfigurationModule {}

/** Technical services with no business rules. Never imports from `modules/`. */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv, envFilePath }),
    ConfigurationModule,
    DatabaseModule,
    StorageModule,
    EmailModule,
  ],
  providers: [GeoIpService, OutboxService],
  exports: [GeoIpService, OutboxService],
})
export class PlatformModule {}
