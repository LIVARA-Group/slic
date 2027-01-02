import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { accounts, type Database, emailVerifications, outbox } from '@repo/database';
import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { AuditLog } from '../src/modules/audit/index.js';
import { DRIZZLE } from '../src/platform/database/database.constants.js';
import { MaintenanceService } from '../src/platform/jobs/maintenance.service.js';
import { OutboxService } from '../src/platform/outbox/outbox.service.js';

/** Every route that may be called without a session. Extending it is a deliberate decision. */
const PUBLIC = [
  'GET /api/health/live',
  'GET /api/health/ready',
  'GET /api/v1/status',
  'POST /api/auth/email-verification/:token/confirm',
  'POST /api/auth/recovery',
  'POST /api/auth/recovery/verify',
  'POST /api/auth/sign-in',
  'POST /api/auth/sign-in/verify',
  'POST /api/auth/sign-up',
  'POST /api/auth/sign-up/verify',
];

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

describe('Architecture guarantees (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
    await app.init();
  });
  afterAll(() => app?.close());

  it('requires a session on every route that is not explicitly public', async () => {
    const stack: Layer[] = app.getHttpAdapter().getInstance().router.stack;
    const routes = stack.flatMap(({ route }) =>
      route && /^\/api\/[a-z0-9]/.test(route.path)
        ? Object.keys(route.methods)
            .filter((m) => ['get', 'post', 'put', 'patch', 'delete'].includes(m))
            .map((method) => ({ method, path: route.path }))
        : [],
    );
    expect(routes.length).toBeGreaterThan(25);

    const open: string[] = [];
    for (const [index, { method, path }] of routes.entries()) {
      const url = path.replace(/:\w+/g, 'x');
      const verb = method as 'get' | 'post' | 'put' | 'patch' | 'delete';
      const response = await request(app.getHttpServer())
        [verb](url)
        .set('x-forwarded-for', `198.51.100.${index}`)
        .set('sec-fetch-site', 'same-origin');
      if (response.status !== 401) open.push(`${method.toUpperCase()} ${path}`);
    }
    expect(open.sort()).toEqual([...PUBLIC].sort());
  });

  it('delivers a queued job, records the audit trail and cleans up', async () => {
    const db = app.get<Database>(DRIZZLE);
    const jobs = app.get(OutboxService);
    const id = crypto.randomUUID().slice(0, 12);
    const [account] = await db
      .insert(accounts)
      .values({ username: `ob_${id}`, email: `${id}@example.test` })
      .returning();
    if (!account) throw new Error('no account');
    await db.delete(outbox);
    await jobs.enqueue(db, 'email.verification', { accountId: account.id });
    await app.get(AuditLog).record(db, { type: 'sign_up', accountId: account.id });

    expect(await jobs.processDue()).toBe(1);
    const [job] = await db.select().from(outbox);
    expect(job?.processedAt).not.toBeNull();
    expect(job?.payload).toEqual({});
    const links = await db
      .select()
      .from(emailVerifications)
      .where(eq(emailVerifications.accountId, account.id));
    expect(links[0]?.email).toBe(account.email);

    await app.get(MaintenanceService).cleanup();
    const left = await db.execute(sql`SELECT count(*)::int AS n FROM outbox`);
    expect(left.rows[0]?.n).toBe(0);
    await db.delete(accounts).where(eq(accounts.id, account.id));
  });

  it('keeps a failed job for a later retry', async () => {
    const db = app.get<Database>(DRIZZLE);
    const jobs = app.get(OutboxService);
    await db.delete(outbox);
    await db.insert(outbox).values({ type: 'unknown', payload: {} });
    await jobs.processDue();
    const [job] = await db.select().from(outbox);
    expect(job?.processedAt).toBeNull();
    expect(job?.attempts).toBe(1);
    expect(job?.availableAt.getTime()).toBeGreaterThan(Date.now());
    await db.delete(outbox);
  });
});
