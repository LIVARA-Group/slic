import type { Database } from '@repo/database';

export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
/** Repositories accept either, so the use case decides the transaction boundary. */
export type Db = Database | Tx;
