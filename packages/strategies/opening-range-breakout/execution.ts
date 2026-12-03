import {
  nearestTick,
  type StrategyEntryFill,
  type StrategyEntryOrder,
  type StrategyExecutionPort,
  type StrategyExitFill,
  type StrategyExitOrder,
} from '@ai-trading/contracts/trading-engine';

/**
 * R3 reference port. The evaluator assumes the protected price fills and exits at the
 * touched price, so this port keeps the pre-R4 signal stream byte-identical.
 */
export const R3_DEFAULT_EXECUTION_PORT: StrategyExecutionPort = {
  pricing: {
    adverseTicks: 0,
    estimatedBuyCostRate: 0,
  },

  enter(order: StrategyEntryOrder): StrategyEntryFill {
    return {
      decision: 'filled',
      instrumentId: order.instrumentId,
      signalAt: order.signalAt,
      candleStart: null,
      quantity: order.quantity,
      limitPrice: order.limitPrice,
      fillPrice: order.limitPrice,
      reasonCode: 'filled',
      slippageTicks: 0,
      spreadTicks: 0,
      stopPrice: order.stopPrice,
      targetPrice: null,
    };
  },

  markExit(order: StrategyExitOrder): StrategyExitFill | null {
    const price =
      order.exitType === 'stop'
        ? r3StopPrice(order)
        : order.exitType === 'target'
          ? r3TargetPrice(order)
          : null;
    if (price === null) return null;
    return r3ExitFill(order, order.exitType, price);
  },

  eod(order: StrategyExitOrder): StrategyExitFill | null {
    const reference = order.eodUseClose ? order.bar.close : order.bar.open;
    return r3ExitFill(order, 'eod', nearestTick(reference, order.tickSize));
  },

  netPnl(): number | null {
    return null;
  },
};

function r3StopPrice(order: StrategyExitOrder): number | null {
  if (order.bar.low > order.stopPrice) return null;
  const raw = order.bar.open <= order.stopPrice ? order.bar.open : order.stopPrice;
  return nearestTick(raw, order.tickSize);
}

function r3TargetPrice(order: StrategyExitOrder): number | null {
  if (order.bar.high < order.targetPrice) return null;
  const raw = order.bar.open >= order.targetPrice ? order.bar.open : order.targetPrice;
  return nearestTick(raw, order.tickSize);
}

function r3ExitFill(
  order: StrategyExitOrder,
  exitType: StrategyExitFill['exitType'],
  fillPrice: number,
): StrategyExitFill {
  return {
    instrumentId: order.instrumentId,
    exitType,
    candleStart: order.candleStart,
    quantity: order.quantity,
    fillPrice,
    reasonCode: 'filled',
    slippageTicks: 0,
    spreadTicks: 0,
  };
}
