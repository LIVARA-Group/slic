import { type DynamicModule, Module } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import { JobRunner, RUN_JOBS } from './job-runner.js';
import { MaintenanceService } from './maintenance.service.js';

@Module({})
export class JobsModule {
  /** `forced` is used by the worker; the API follows configuration. */
  static register(forced = false): DynamicModule {
    return {
      module: JobsModule,
      providers: [
        MaintenanceService,
        JobRunner,
        {
          provide: RUN_JOBS,
          inject: [AppConfig],
          useFactory: (config: AppConfig) => forced || config.jobsInProcess,
        },
      ],
      exports: [MaintenanceService],
    };
  }
}
