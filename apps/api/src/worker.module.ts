import { Module } from '@nestjs/common';
import { CoreModule } from './core.module.js';
import { EmailVerificationService } from './modules/accounts/index.js';
import { JobsModule } from './platform/jobs/jobs.module.js';

@Module({
  imports: [CoreModule, JobsModule.register(true)],
  // Registers its job handlers on start-up.
  providers: [EmailVerificationService],
})
export class WorkerModule {}
