# API architecture

Modular monolith. One image, two processes: `dist/main.js` (HTTP) and `dist/worker.js` (jobs).

```
src/
  platform/   config, database, http, security, logging, mail, storage, geoip, outbox, jobs
  modules/
    identity/   account repository (the base both auth and accounts stand on)
    audit/      security event log
    auth/       sign-up, sign-in, reauth, recovery, passkeys, sessions, webauthn
    accounts/   whoami, email verification, export, deactivation, deletion
    settings/   preferences
    profile/    profile, email change, avatar
    health/ status/
```

## Rules (checked by `pnpm arch` in CI)

1. `platform` never imports `modules`.
2. A module imports another only through its `index.ts`.
3. No import cycles.

## Conventions

- Every route needs a session unless marked `@Public()`. `test/architecture.e2e-spec.ts` holds the allowlist.
- Controller: HTTP only. Service: rules and transaction boundary. Repository: queries, accepts `db` or `tx`.
- WebAuthn goes through `CeremonyService` and `WebAuthnAdapter` only.
- Side effects (email) are queued with `OutboxService.enqueue(tx, …)`. Payloads carry no secrets.
- Security-relevant changes call `AuditLog.record` in the same transaction.
- Retention periods live in `platform/jobs/maintenance.service.ts`.
- Only `platform/config` reads the environment.
