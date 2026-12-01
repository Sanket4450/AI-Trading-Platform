import type { JsonSchema, StrategyRuntimeResolution } from '@ai-trading/contracts/domain';
import type { Strategy } from '@ai-trading/contracts/trading-engine';
import type { CodeRef } from '@ai-trading/contracts/strategies';
import { parseCodeRef, resolveRegisteredStrategyRuntime } from '@ai-trading/contracts/strategies';
import { openingRangeBreakout } from './opening-range-breakout/strategy.js';

/** Static registry: adding a strategy is a code change plus a database version row. */
const REGISTRY: ReadonlyMap<string, Strategy> = new Map([
  [openingRangeBreakout.code, openingRangeBreakout],
]);

export type { CodeRef };
export { parseCodeRef };
export { REGISTRY };

export function registeredStrategy(code: string): Strategy | null {
  return REGISTRY.get(code) ?? null;
}

export function listRegisteredStrategies(): Strategy[] {
  return [...REGISTRY.values()].sort((a, b) => a.code.localeCompare(b.code));
}

export function resolveStrategyRuntime(input: {
  code: string;
  codeRef: string | null;
  parameterSchema: JsonSchema;
}): StrategyRuntimeResolution {
  return resolveRegisteredStrategyRuntime(input, registeredStrategy);
}
