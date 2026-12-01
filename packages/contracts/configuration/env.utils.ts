import { envSchema } from './env.constants.js';
import type { Env } from './env.types.js';

export function validateEnv(config: Record<string, unknown>): Env {
  return envSchema.parse(config);
}
