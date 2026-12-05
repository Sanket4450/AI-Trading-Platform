# Design patterns

| Pattern                  | Application                            | Required design outcome                                                                              | Current realization |
| ------------------------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------- |
| Strategy pattern         | Trading strategies                     | New strategies can be added without modifying existing strategy logic                                | R3 delivered the ORB evaluator and static registry; R4 extracts the shared session book |
| Plug-in registry         | Strategy engine                        | Strategies can be independently enabled, disabled, configured and versioned                          | R3 delivered the registry; R4 pins the runnable version and its four bindings per run |
| Ports and adapters       | Market data and broker integrations    | Upstox can be replaced or supplemented without changing strategy logic                               | `packages/adapters` owns the read-only Upstox client; R4 adds a simulated execution port; live broker ports are R5 |
| Modular monolith         | NestJS application                     | Clear module boundaries without premature microservice complexity                                    | 17 Nx projects with `scripts/check-boundaries.mjs` enforcing the dependency contracts |
| Event-driven processing  | Signals, orders, fills and risk events | Components communicate through standardized events and persist important state transitions           | `domain_events`, `job_run_events`, Redis job broadcasts and the R4 replay pipeline are delivered; order/fill/risk events are reserved |
| Shared strategy contract | Backtesting and live execution         | One strategy implementation serves both environments, preventing separate signal logic from drifting | R3 and R4 share one ORB session book; only the injected execution port differs. Live execution is still unimplemented |
| Independent risk policy  | Risk engine                            | No strategy can bypass portfolio limits or send orders directly to the broker                        | Risk config sizes R4 simulated trades; enforcement of daily loss/drawdown/kill switch is R5 |
| Versioned configuration  | Strategies and risk rules              | Every backtest and live trade records the exact configuration and strategy version used              | R4 pins parameter, risk, cost and slippage configuration ids on every run |

## Current boundary rules

- Apps never depend on apps.
- Packages and tests never depend on apps.
- `domain` has no internal dependencies.
- `trading-engine` and `strategies` depend only on `contracts`.
- `backtesting` depends on `contracts`, `domain`, `trading-engine`, `risk-engine` and
  `execution-engine`; it does not depend on `strategies` (the worker injects the execution port).
- `execution-engine` defines broker ports; only `adapters` implements them.
- `market-data` depends only on `domain`; `adapters` may depend on `domain`, `market-data` and
  `execution-engine`.
- `database` and `configuration` depend only on `domain`.
- No package imports NestJS, Next.js or React.

The allowed map in `scripts/check-boundaries.mjs` is the authoritative contract; update it when a
legitimate dependency changes.

## As-built notes

- The event-driven surface that actually runs in R2 is the job ledger plus Redis pub/sub. It is not
  a general trading event bus.
- Versioned configuration is the strongest delivered design pattern: every strategy version has a
  `parameters` binding, the runnable version also binds risk, cost and slippage, and the API exposes
  an effective-config lookup.
- R4 proves the shared-strategy-contract pattern: the ORB rules exist once, and the fill model is a
  swappable port. Live execution and risk enforcement are deliberately still scaffolded, not
  claimed as working features.
