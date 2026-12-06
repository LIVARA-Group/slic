import { Inject, Injectable, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import type { Database } from '@repo/database';
import { sql } from 'drizzle-orm';
import type { Pool } from 'pg';
import { DATABASE } from './database.constants.js';

interface DatabaseConnection {
  db: Database;
  pool: Pool;
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnApplicationShutdown {
  constructor(
    @Inject(DATABASE)
    private readonly connection: DatabaseConnection,
  ) {}

  get database(): Database {
    return this.connection.db;
  }

  async onModuleInit(): Promise<void> {
    await this.connection.db.execute(sql`SELECT 1`);
  }

  async onApplicationShutdown(): Promise<void> {
    console.log('[DatabaseService] Closing PostgreSQL pool');
    await this.connection.pool.end();
    console.log('[DatabaseService] PostgreSQL pool closed');
  }
}
