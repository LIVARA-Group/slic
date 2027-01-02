import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';

/** A software ES256 passkey, enough to drive the real server-side verification. */
const ORIGIN = process.env.WEBAUTHN_ORIGIN ?? 'http://localhost:5173';
const RP_ID = process.env.WEBAUTHN_RP_ID ?? 'localhost';

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest();
const head = (major: number, n: number) =>
  Buffer.from(
    n < 24
      ? [(major << 5) | n]
      : n < 256
        ? [(major << 5) | 24, n]
        : [(major << 5) | 25, n >> 8, n & 255],
  );

function cbor(value: unknown): Buffer {
  if (typeof value === 'number') return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  if (typeof value === 'string') return Buffer.concat([head(3, value.length), Buffer.from(value)]);
  const entries = [...(value as Map<unknown, unknown>)];
  return Buffer.concat([
    head(5, entries.length),
    ...entries.flatMap(([key, item]) => [cbor(key), cbor(item)]),
  ]);
}

export function virtualAuthenticator() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const rawId = randomBytes(32);
  const id = rawId.toString('base64url');
  let userHandle = '';

  const clientData = (type: string, challenge: string) =>
    Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN }));
  const credential = <T>(response: T) => ({
    id,
    rawId: id,
    type: 'public-key' as const,
    clientExtensionResults: {},
    response,
  });

  return {
    create(options: { challenge: string; user: { id: string } }, userVerification = true) {
      userHandle = options.user.id;
      const key = new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(String(jwk.x), 'base64url')],
        [-3, Buffer.from(String(jwk.y), 'base64url')],
      ]);
      const authData = Buffer.concat([
        sha256(RP_ID),
        Buffer.from([userVerification ? 0x45 : 0x41]),
        Buffer.alloc(20),
        Buffer.from([0, rawId.length]),
        rawId,
        cbor(key),
      ]);
      const attestation = new Map<string, unknown>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', authData],
      ]);
      return credential({
        clientDataJSON: clientData('webauthn.create', options.challenge).toString('base64url'),
        attestationObject: cbor(attestation).toString('base64url'),
        transports: ['internal'],
      });
    },
    get(options: { challenge: string }) {
      const data = clientData('webauthn.get', options.challenge);
      const authData = Buffer.concat([sha256(RP_ID), Buffer.from([0x05]), Buffer.alloc(4)]);
      return credential({
        clientDataJSON: data.toString('base64url'),
        authenticatorData: authData.toString('base64url'),
        signature: sign('sha256', Buffer.concat([authData, sha256(data)]), privateKey).toString(
          'base64url',
        ),
        userHandle,
      });
    },
  };
}
