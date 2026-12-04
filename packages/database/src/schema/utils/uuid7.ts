import { uuid } from 'drizzle-orm/pg-core';
import { v7 as uuidv7 } from 'uuid';

export function uuidv7PrimaryKey(name = 'id') {
  return uuid(name).primaryKey().$defaultFn(uuidv7);
}
