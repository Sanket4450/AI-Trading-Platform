import type { z } from 'zod';
import { envSchema, researchModes } from '@ai-trading/contracts/configuration';
import type { Env } from '@ai-trading/contracts/configuration';

export { envSchema, researchModes, tradingModes, validateEnv } from '@ai-trading/contracts/configuration';
export type { Env } from '@ai-trading/contracts/configuration';

const envKeys = Object.keys(envSchema.shape) as Array<keyof Env>;

/**
 * Reads one variable through the schema on access. Parsing is deliberately lazy so importing a
 * package never validates the whole environment and so tests can set a variable before first use.
 */
function readEnvValue<K extends keyof Env>(key: K): Env[K] {
  const schema = (envSchema.shape as Record<string, z.ZodTypeAny>)[key];
  return schema.parse(process.env[key]) as Env[K];
}

const envValues = {} as Env;

for (const key of envKeys) {
  Object.defineProperty(envValues, key, {
    enumerable: true,
    configurable: false,
    get: () => readEnvValue(key),
  });
}

/** The single runtime source of truth for every environment variable. */
export const env: Readonly<Env> = Object.freeze(envValues);

/**
 * R4 is a research capability, not a trading capability. Accepting only
 * offline, research and backtesting makes paper/live unreachable from a
 * configuration change.
 */
export function assertResearchMode(mode: string | undefined = env.TRADING_MODE): void {
  const resolved = mode ?? 'offline';
  if (!(researchModes as readonly string[]).includes(resolved)) {
    throw new Error(
      `TRADING_MODE must be offline, research or backtesting. Refusing to start with TRADING_MODE=${resolved}.`,
    );
  }
}

/** R1 compatibility alias. R2 callers should use assertResearchMode. */
export function assertOfflineMode(mode: string | undefined = env.TRADING_MODE): void {
  assertResearchMode(mode);
}
