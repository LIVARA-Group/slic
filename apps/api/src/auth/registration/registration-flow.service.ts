import { randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { type Database, registrationFlows } from '@repo/database';
import type { SignUpAccountRequest } from '@repo/shared';
import { DRIZZLE } from '../../database/database.constants.js';

@Injectable()
export class RegistrationFlowService {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
  ) {}

  async create(body: SignUpAccountRequest) {
    const flowId = randomUUID();
    const userId = randomUUID();

    const [flow] = await this.database
      .insert(registrationFlows)
      .values({
        flowId,
        userId,
        username: body.username,
        email: body.email.toLowerCase(),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000), // 5m
      })
      .returning();

    if (!flow) {
      throw new ConflictException('Unable to create registration flow');
    }

    return flow;
  }
}
