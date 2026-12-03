import type { Bar } from '@ai-trading/contracts/domain';
import {
  adverseTicksFor,
  computeCostSet,
  estimatedBuyCostRate,
  roundCurrency,
  simulateEntryFillAtLimit,
  simulateExitFill,
  type SimulatedExecutionConfig,
} from '@ai-trading/contracts/backtesting';
import type {
  StrategyEntryFill,
  StrategyEntryOrder,
  StrategyExecutionFillSet,
  StrategyExecutionPort,
  StrategyExitFill,
  StrategyExitOrder,
} from '@ai-trading/contracts/trading-engine';

/**
 * R4 execution port: the next one-minute bar decides an entry, and exits apply the
 * configured adverse ticks. It never reads past bars or invents a fill path.
 */
export function createSimulatedExecutionPort(
  config: SimulatedExecutionConfig,
): StrategyExecutionPort {
  const multiplier = config.adverseMultiplier ?? 1;
  const adverseTicks = adverseTicksFor(config.slippageModel, multiplier);
  const slippageTicks = config.slippageModel.slippageTicks * multiplier;
  const spreadTicks = config.slippageModel.spreadTicks * multiplier;

  return {
    pricing: {
      adverseTicks,
      estimatedBuyCostRate: estimatedBuyCostRate(config.costModel),
    },

    enter(order: StrategyEntryOrder): StrategyEntryFill {
      const base = {
        instrumentId: order.instrumentId,
        signalAt: order.signalAt,
        quantity: order.quantity,
        limitPrice: order.limitPrice,
        stopPrice: order.stopPrice,
        targetPrice: null,
        slippageTicks,
        spreadTicks,
      };
      if (!order.nextBar) {
        return {
          ...base,
          decision: 'cancelled',
          candleStart: null,
          fillPrice: null,
          reasonCode: 'no_fill_in_bar',
        };
      }

      const result = simulateEntryFillAtLimit({
        limitPrice: order.limitPrice,
        nextBar: prices(order.nextBar),
        tickSize: order.tickSize,
        adverseTicks,
      });
      return {
        ...base,
        decision: result.status === 'filled' ? 'filled' : 'cancelled',
        candleStart: order.nextBar.timestamp,
        fillPrice: result.fillPrice,
        reasonCode: result.reasonCode,
      };
    },

    markExit(order: StrategyExitOrder): StrategyExitFill | null {
      if (order.exitType === 'eod') return null;
      const result = simulateExitFill({
        exitType: order.exitType,
        stopPrice: order.stopPrice,
        targetPrice: order.targetPrice,
        tickSize: order.tickSize,
        adverseTicks,
        bar: prices(order.bar),
      });
      return result ? exitFill(order, result.price, slippageTicks, spreadTicks) : null;
    },

    eod(order: StrategyExitOrder): StrategyExitFill | null {
      const result = simulateExitFill({
        exitType: 'eod',
        stopPrice: order.stopPrice,
        targetPrice: order.targetPrice,
        tickSize: order.tickSize,
        adverseTicks,
        bar: prices(order.bar),
        eodUseClose: order.eodUseClose ?? false,
      });
      return result ? exitFill(order, result.price, slippageTicks, spreadTicks) : null;
    },

    netPnl(fills: StrategyExecutionFillSet): number | null {
      if (fills.entry.fillPrice === null) return null;
      const quantity = fills.entry.quantity;
      const gross = (fills.exit.fillPrice - fills.entry.fillPrice) * quantity;
      const costs = computeCostSet({
        model: config.costModel,
        quantity,
        entryPrice: fills.entry.fillPrice,
        exitPrice: fills.exit.fillPrice,
      });
      return roundCurrency(gross - costs.total);
    },
  };
}

function prices(bar: Bar): { open: number; high: number; low: number; close: number } {
  return { open: bar.open, high: bar.high, low: bar.low, close: bar.close };
}

function exitFill(
  order: StrategyExitOrder,
  fillPrice: number,
  slippageTicks: number,
  spreadTicks: number,
): StrategyExitFill {
  return {
    instrumentId: order.instrumentId,
    exitType: order.exitType,
    candleStart: order.candleStart,
    quantity: order.quantity,
    fillPrice,
    reasonCode: 'filled',
    slippageTicks,
    spreadTicks,
  };
}
