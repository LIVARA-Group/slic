import { Global, Module } from '@nestjs/common';
import { AccountRepository } from './account.repository.js';

@Global()
@Module({ providers: [AccountRepository], exports: [AccountRepository] })
export class IdentityModule {}
