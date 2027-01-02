import { Module } from '@nestjs/common';
import { AuditModule } from './modules/audit/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { PlatformModule } from './platform/platform.module.js';

/** Shared by the HTTP process and the worker. */
@Module({ imports: [PlatformModule, IdentityModule, AuditModule] })
export class CoreModule {}
