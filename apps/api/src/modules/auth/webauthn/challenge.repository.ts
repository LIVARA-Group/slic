import { Inject, Injectable } from '@nestjs/common';
import {
  type AuthChallenge,
  authChallenges,
  type CreateAuthChallenge,
  type Database,
} from '@repo/database';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import type { Tx } from '../../../platform/database/database.types.js';

export interface ChallengeOwner {
  accountId: string;
  sessionId: string;
}

@Injectable()
export class ChallengeRepository {
  constructor(@Inject(DRIZZLE) private readonly database: Database) {}

  async insert(values: CreateAuthChallenge): Promise<void> {
    await this.database.insert(authChallenges).values(values);
  }

  async lockActive(
    tx: Tx,
    flowId: string,
    purpose: AuthChallenge['purpose'],
    owner?: ChallengeOwner,
  ): Promise<AuthChallenge | undefined> {
    const [challenge] = await tx
      .select()
      .from(authChallenges)
      .where(
        and(
          eq(authChallenges.flowId, flowId),
          eq(authChallenges.purpose, purpose),
          owner ? eq(authChallenges.accountId, owner.accountId) : undefined,
          owner ? eq(authChallenges.sessionId, owner.sessionId) : undefined,
          isNull(authChallenges.consumedAt),
          gt(authChallenges.expiresAt, new Date()),
        ),
      )
      .limit(1)
      .for('update');
    return challenge;
  }

  async consume(tx: Tx, id: AuthChallenge['id']): Promise<void> {
    await tx
      .update(authChallenges)
      .set({ consumedAt: new Date() })
      .where(eq(authChallenges.id, id));
  }
}
