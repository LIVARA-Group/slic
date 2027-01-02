import { Global, Module } from '@nestjs/common';
import { createDatabase } from '@repo/database';
import { AppConfig } from '../config/app-config.js';
import { DATABASE, DRIZZLE } from './database.constants.js';
import { DatabaseService } from './database.service.js';

type DatabaseConnection = ReturnType<typeof createDatabase>;

@Global()
@Module({
  providers: [
    {
      provide: DATABASE,
      inject: [AppConfig],
      useFactory: (config: AppConfig) => {
        if (!config.databaseUrl) throw new Error('DATABASE_URL is required');
        return createDatabase(config.databaseUrl);
      },
    },
    {
      provide: DRIZZLE,
      inject: [DATABASE],
      useFactory: (connection: DatabaseConnection) => connection.db,
    },
    DatabaseService,
  ],
  exports: [DATABASE, DRIZZLE, DatabaseService],
})
export class DatabaseModule {}
