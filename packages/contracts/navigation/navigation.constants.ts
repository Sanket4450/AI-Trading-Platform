import type { RouteMeta } from './navigation.types.js';

/** Query key that carries the origin page of a drill-down. */
export const FROM_PARAM = 'from';

/**
 * Routes a detail page may return to. Restricting the target to known list pages keeps a crafted
 * `from` from turning the back control into an open redirect.
 */
export const ORIGIN_PATHS = new Set([
  '/',
  '/accounts',
  '/instruments',
  '/issues',
  '/strategies',
  '/backtests',
  '/jobs',
  '/api-calls',
  '/audit',
  '/settings',
]);

export const ROUTES: Record<string, RouteMeta> = {
  '/': {
    title: 'Overview',
    description: 'Trading mode, system health, data coverage and recent activity at a glance.',
  },
  '/accounts': {
    title: 'Accounts',
    description: 'Broker accounts, their equity, tradable instruments and trading sessions.',
  },
  '/instruments': {
    title: 'Instruments',
    description: 'Browse the instruments marked for data sync and download missing history.',
  },
  '/issues': {
    title: 'Issues',
    description:
      'Active data and ingestion problems, the window they cover and the evidence behind them.',
  },
  '/strategies': {
    title: 'Strategies',
    description:
      'Registered strategies with their versions, parameter bindings and activation state.',
  },
  '/backtests': {
    title: 'Backtests',
    description:
      'Simulated R4 research runs with pinned costs, fills, equity, metrics and promotion gates.',
  },
  '/jobs': {
    title: 'Jobs',
    description: 'Scheduled and manual jobs with progress, timing and outcomes.',
  },
  '/api-calls': {
    title: 'API calls',
    description:
      'Every outbound provider request with its outcome, latency and exact failure detail.',
  },
  '/audit': {
    title: 'Audit',
    description: 'A permanent history of sign-ins, configuration changes and system actions.',
  },
  '/settings': {
    title: 'Settings',
    description:
      'System preferences, provider connection details, configuration history and provider issues.',
  },
};

export const COVERAGE_DAY_META: RouteMeta = {
  title: 'Coverage day',
  description:
    'How many minute bars were stored versus expected for this day, with gaps highlighted.',
};

export const EVALUATIONS_META: RouteMeta = {
  title: 'Evaluations',
  description:
    'Research evaluation runs for this strategy, their status, date range and signal counts.',
};

export const EVALUATION_RUN_META: RouteMeta = {
  title: 'Evaluation run',
  description:
    'Pinned inputs, summary counts, research signals and the instrument-day explainability ledger.',
};

export const DETAIL_ROUTES: Array<{ prefix: string; meta: RouteMeta }> = [
  {
    prefix: '/accounts/',
    meta: {
      title: 'Account',
      description:
        'Account details, tradable instruments, equity snapshots and recent trading sessions.',
    },
  },
  {
    prefix: '/instruments/',
    meta: {
      title: 'Instrument',
      description:
        'Download coverage, run history, provider mappings and data issues for this instrument.',
    },
  },
  {
    prefix: '/strategies/',
    meta: {
      title: 'Strategy',
      description: 'Versions, parameter bindings and activation state for this strategy.',
    },
  },
  {
    prefix: '/backtests/',
    meta: {
      title: 'Backtest',
      description:
        'Pinned inputs, windows, equity, trades, intents and promotion reviews for this simulated run.',
    },
  },
  {
    prefix: '/jobs/',
    meta: {
      title: 'Job',
      description: 'Progress, timing and details for this job run.',
    },
  },
  {
    prefix: '/settings/',
    meta: {
      title: 'Settings',
      description: 'Provider state, configuration history and system preferences.',
    },
  },
];

export const FALLBACK_ROUTE_META: RouteMeta = { title: 'AI Trading System', description: '' };

export const COVERAGE_DAY_PATTERN = /^\/instruments\/[^/]+\/coverage\//;
export const EVALUATION_RUN_PATTERN = /^\/strategies\/[^/]+\/evaluations\/[^/]+$/;
export const EVALUATIONS_PATTERN = /^\/strategies\/[^/]+\/evaluations$/;

/** Maximum accepted length of a `from` return path. */
export const MAX_RETURN_PATH_LENGTH = 512;

/** Shape test for an in-app return path. */
export const SAFE_RETURN_PATH_PATTERN = /^\/[A-Za-z0-9\-._~!$&'()*+,;=:@%/?]*$/;
export const STRATEGY_EVALUATIONS_PATTERN = /^\/strategies\/[^/]+\/evaluations$/;
