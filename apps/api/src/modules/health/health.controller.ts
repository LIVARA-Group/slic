import { Public } from '../../platform/http/public.decorator.js';
import { Controller, Get, Inject } from '@nestjs/common';
import { HealthCheck, HealthCheckService, MemoryHealthIndicator } from '@nestjs/terminus';
import { type Database } from '@repo/database';
import { sql } from 'drizzle-orm';
import { DRIZZLE } from '../../platform/database/database.constants.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(
    @Inject(HealthCheckService)
    private readonly health: HealthCheckService,
    @Inject(MemoryHealthIndicator)
    private readonly memory: MemoryHealthIndicator,
    @Inject(DRIZZLE)
    private readonly database: Database,
  ) {}

  /** Liveness: the process is up and the event loop answers. No dependencies checked. */
  @Get('live')
  @HealthCheck()
  live() {
    return this.health.check([]);
  }

  /** Readiness: add dependency checks here (database, cache, ...). */
  @Get('ready')
  @HealthCheck()
  ready() {
    return this.health.check([
      () => this.memory.checkHeap('memory_heap', 512 * 1024 * 1024),
      async () => {
        await this.database.execute(sql`SELECT 1`);
        return { database: { status: 'up' } };
      },
    ]);
  }
}
