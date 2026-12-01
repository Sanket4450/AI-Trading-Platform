import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '@ai-trading/configuration';
import * as schema from './schema/index.js';

const connectionString = env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not set');
}

const client = postgres(connectionString, { max: 10 });

export const db = drizzle(client, { schema });
export type Database = typeof db;

export async function closeDatabase(): Promise<void> {
  await client.end({ timeout: 5 });
}
