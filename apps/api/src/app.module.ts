import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { CoreModule } from './core.module.js';
import { AccountsModule } from './modules/accounts/index.js';
import { AuthModule, SessionGuard } from './modules/auth/index.js';
import { HealthModule } from './modules/health/index.js';
import { ProfileModule } from './modules/profile/index.js';
import { SettingsModule } from './modules/settings/index.js';
import { StatusModule } from './modules/status/index.js';
import { ErrorFilter } from './platform/http/error.filter.js';
import { JobsModule } from './platform/jobs/jobs.module.js';
import { RequestLogMiddleware } from './platform/logging/request-log.middleware.js';
import { BrowserRequestMiddleware } from './platform/security/browser-request.middleware.js';
import { RateLimitGuard } from './platform/security/rate-limit.guard.js';

@Module({
  imports: [
    CoreModule,
    JobsModule.register(),
    AuthModule,
    AccountsModule,
    SettingsModule,
    ProfileModule,
    HealthModule,
    StatusModule,
  ],
  providers: [
    // Order matters: abuse is counted before the session lookup.
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_FILTER, useClass: ErrorFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestLogMiddleware, BrowserRequestMiddleware)
      .forRoutes({ path: '{*path}', method: RequestMethod.ALL });
  }
}
