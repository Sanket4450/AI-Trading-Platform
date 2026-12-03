/**
 * @ai-trading/backtesting
 * Public entry point. The pure R4 engine (window planning, fills, costs, corporate
 * actions, equity, metrics and gates) lives in the contracts namespace; this package
 * keeps framework-free engine composition added by later phases.
 */
export * from '@ai-trading/contracts/backtesting';
export * from './simulated-execution/port.js';
