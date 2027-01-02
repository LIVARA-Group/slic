import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { virtualAuthenticator } from './virtual-authenticator.js';

describe('Passkey flows (e2e)', () => {
  let app: INestApplication<App>;
  const name = () => `pk_${randomUUID().slice(0, 12)}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    // A unique client IP per request keeps rate limits out of the functional tests.
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
    await app.init();
  });
  afterAll(() => app?.close());

  const post = (path: string, body?: object, cookie?: string) =>
    request(app.getHttpServer())
      .post(`/api${path}`)
      .set('x-forwarded-for', [...randomBytes(4)].join('.'))
      .set('sec-fetch-site', 'same-origin')
      .set('cookie', cookie ?? '')
      .send(body);

  async function signUp(username = name(), userVerification = true) {
    const authenticator = virtualAuthenticator();
    const start = await post('/auth/sign-up', { username, email: `${randomUUID()}@example.test` });
    const finish = () =>
      post('/auth/sign-up/verify', {
        flowId: start.body.flowId,
        response: authenticator.create(start.body.options, userVerification),
      });
    return { authenticator, username, finish };
  }

  const cookieOf = (res: request.Response) => String(res.headers['set-cookie']).split(';')[0] ?? '';

  async function signIn(authenticator: ReturnType<typeof virtualAuthenticator>, username?: string) {
    const start = await post('/auth/sign-in', { username });
    return post('/auth/sign-in/verify', {
      flowId: start.body.flowId,
      response: authenticator.get(start.body.options),
    });
  }

  it('signs up, then signs in with and without a username', async () => {
    const user = await signUp();
    await user.finish().expect(201);
    expect((await signIn(user.authenticator, user.username.toUpperCase())).status).toBe(201);
    expect((await signIn(user.authenticator)).status).toBe(201);
  });

  it('answers 400, not 500, to a response without user verification', async () => {
    await (await signUp(name(), false)).finish().expect(400);
  });

  it('answers 409 when two flows race for one username', async () => {
    const username = name();
    const first = await signUp(username);
    const second = await signUp(username);
    await first.finish().expect(201);
    await second.finish().expect(409);
  });

  it('allows a removed passkey to be added again', async () => {
    const user = await signUp();
    const cookie = cookieOf(await user.finish());
    const reauth = await post('/auth/passkey/reauthentication', {}, cookie);
    await post(
      '/auth/passkey/reauthentication/verify',
      { flowId: reauth.body.flowId, response: user.authenticator.get(reauth.body.options) },
      cookie,
    ).expect(201);

    const second = virtualAuthenticator();
    const add = async () => {
      const start = await post('/auth/passkey/registration', {}, cookie).expect(201);
      await post(
        '/auth/passkey/registration/verify',
        { flowId: start.body.flowId, response: second.create(start.body.options) },
        cookie,
      ).expect(200);
    };
    await add();
    const list = await request(app.getHttpServer())
      .get('/api/auth/settings/passkeys')
      .set('cookie', cookie);
    const added = list.body.items.find((p: { id: string }) => p.id !== list.body.activePasskey);
    await request(app.getHttpServer())
      .delete(`/api/auth/passkey/${added.id}`)
      .set('sec-fetch-site', 'same-origin')
      .set('cookie', cookie)
      .expect(204);
    await add();
  });

  it('recovers an account once and revokes the old passkey and session', async () => {
    const user = await signUp();
    const cookie = cookieOf(await user.finish());
    const reauth = await post('/auth/passkey/reauthentication', {}, cookie);
    await post(
      '/auth/passkey/reauthentication/verify',
      { flowId: reauth.body.flowId, response: user.authenticator.get(reauth.body.options) },
      cookie,
    ).expect(201);
    const { phrase } = (await post('/auth/recovery-phrase', {}, cookie)).body;
    await post('/auth/recovery-phrase/confirm', { phrase }, cookie).expect(201);

    const replacement = virtualAuthenticator();
    const start = await post('/auth/recovery', { username: user.username, phrase }).expect(201);
    await post('/auth/recovery/verify', {
      flowId: start.body.flowId,
      response: replacement.create(start.body.options),
    }).expect(201);

    await request(app.getHttpServer()).get('/api/auth').set('cookie', cookie).expect(401);
    await post('/auth/recovery', { username: user.username, phrase }).expect(401);
    expect((await signIn(user.authenticator)).status).toBe(401);
    expect((await signIn(replacement)).status).toBe(201);
  });

  it('answers 400 to an empty WebAuthn response', async () => {
    const start = await post('/auth/sign-in', {});
    await post('/auth/sign-in/verify', { flowId: start.body.flowId, response: {} }).expect(400);
  });

  it('shares one rate limit bucket between URL spellings', async () => {
    const paths = ['sign-in', 'SIGN-IN', 'sign-in/', 'Sign-In/'];
    const statuses: number[] = [];
    for (let i = 0; i < 32; i += 1) {
      const res = await request(app.getHttpServer())
        .post(`/api/auth/${paths[i % paths.length]}`)
        .set('x-forwarded-for', '203.0.113.7')
        .set('sec-fetch-site', 'same-origin')
        .send({});
      statuses.push(res.status);
    }
    expect(statuses.at(-1)).toBe(429);
  });
});
