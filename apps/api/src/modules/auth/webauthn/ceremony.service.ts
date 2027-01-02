import { Inject, Injectable } from '@nestjs/common';
import type { AuthChallenge, CreateAuthChallenge, Database } from '@repo/database';
import { v7 as uuidv7 } from 'uuid';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import type { Tx } from '../../../platform/database/database.types.js';
import { challengeExpired } from '../../../platform/http/domain-error.js';
import { type ChallengeOwner, ChallengeRepository } from './challenge.repository.js';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

/** Lifecycle of a one-time WebAuthn challenge, shared by every ceremony. */
@Injectable()
export class CeremonyService {
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly challenges: ChallengeRepository,
  ) {}

  async open(data: Omit<CreateAuthChallenge, 'flowId' | 'expiresAt'> & { flowId?: string }) {
    const flowId = data.flowId ?? uuidv7();
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
    await this.challenges.insert({ ...data, flowId, expiresAt });
    return flowId;
  }

  /** Locks the challenge, runs the action and consumes the challenge in one transaction. */
  run<T>(
    flowId: string,
    purpose: AuthChallenge['purpose'],
    action: (challenge: AuthChallenge, tx: Tx) => Promise<T>,
    owner?: ChallengeOwner,
  ): Promise<T> {
    return this.database.transaction(async (tx) => {
      const challenge = await this.challenges.lockActive(tx, flowId, purpose, owner);
      if (!challenge) {
        const signedOut = purpose === 'authentication' || purpose === 'reauthentication';
        throw challengeExpired(signedOut ? 401 : 400);
      }
      const result = await action(challenge, tx);
      await this.challenges.consume(tx, challenge.id);
      return result;
    });
  }
}
