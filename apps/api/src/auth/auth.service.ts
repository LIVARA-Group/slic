import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '@repo/database';
import { DATABASE } from '../database/database.constants.js';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DATABASE)
    private readonly database: Database,
  ) {}
}
