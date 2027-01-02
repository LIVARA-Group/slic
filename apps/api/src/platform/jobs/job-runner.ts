import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { OutboxService } from '../outbox/outbox.service.js';
import { MaintenanceService } from './maintenance.service.js';

export const RUN_JOBS = Symbol('RUN_JOBS');
const POLL_MS = 2000;
const CLEANUP_MS = 60 * 60 * 1000;

@Injectable()
export class JobRunner implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(JobRunner.name);
  private timer?: NodeJS.Timeout;
  private current: Promise<void> = Promise.resolve();
  private lastCleanup = 0;
  private stopped = false;

  constructor(
    @Inject(RUN_JOBS) private readonly enabled: boolean,
    private readonly outbox: OutboxService,
    private readonly maintenance: MaintenanceService,
  ) {}

  onApplicationBootstrap() {
    if (this.enabled) this.schedule();
  }

  async onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.current;
  }

  /** The next tick is scheduled only after the previous one finishes. */
  private schedule() {
    this.timer = setTimeout(() => {
      this.current = this.tick().finally(() => {
        if (!this.stopped) this.schedule();
      });
    }, POLL_MS);
  }

  private async tick() {
    try {
      await this.outbox.processDue();
      if (Date.now() - this.lastCleanup >= CLEANUP_MS) {
        this.lastCleanup = Date.now();
        await this.maintenance.cleanup();
      }
    } catch (error) {
      this.logger.error(`Job run failed: ${String(error)}`);
    }
  }
}
