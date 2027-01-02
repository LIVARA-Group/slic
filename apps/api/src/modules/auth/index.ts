export { AuthModule } from './auth.module.js';
export { RecentAuthenticationGuard } from './reauth/recent-auth.guard.js';
export { SessionCookie } from './sessions/session-cookie.js';
export { CurrentAuth } from './sessions/session.decorator.js';
export { SessionGuard } from './sessions/session.guard.js';
export type { AuthenticatedContext, SessionMetadata } from './sessions/session.types.js';
