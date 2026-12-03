import type { OrbParameters, RiskParameters } from '@ai-trading/contracts/domain';
import type { StrategySessionContext } from '@ai-trading/contracts/trading-engine';
import type { OrbSessionResult } from '@ai-trading/contracts/strategies';
import { ORB_MAX_OPEN_POSITIONS } from '@ai-trading/contracts/strategies';
import { R3_DEFAULT_EXECUTION_PORT } from './execution.js';
import { runOrbSession } from './session-book.js';

/**
 * R3 entry point. It runs the shared session book with the reference execution port,
 * which always fills at the protected price and has no accounting.
 */
export function evaluateOrbSession(context: StrategySessionContext): OrbSessionResult {
  return runOrbSession(context, R3_DEFAULT_EXECUTION_PORT);
}

/** Exposed for the golden tests; the defaults are part of the contract. */
export function orbLimits(
  parameters: OrbParameters,
  risk: RiskParameters,
): { maxEntriesPerDay: number; maxOpenPositions: number } {
  return {
    maxEntriesPerDay: Math.max(1, Math.min(parameters.maxEntriesPerDay, risk.maxEntriesPerDay)),
    maxOpenPositions: Math.max(
      1,
      Math.min(parameters.maxOpenPositions, risk.maxOpenPositions, ORB_MAX_OPEN_POSITIONS),
    ),
  };
}
