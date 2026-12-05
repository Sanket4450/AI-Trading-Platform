deleteAllCoverage# AGENTS.md — AI Trading System

Modular monolith for NSE cash-equity research, backtesting and (later) controlled live execution.
Current release is **R4**: shared backtesting and simulated execution. It cannot place orders.

## Working agreement (non-negotiable)

### Clarify before implementing

- Treat any missing requirement, conflicting spec, undefined edge case, or second reasonable
  interpretation as ambiguity that changes behavior. Ask before writing code.
- Batch all questions into one round; state each ambiguity, the plausible interpretations and your
  recommendation. Do not pick a "reasonable default" for feature-level behavior.
- Only proceed silently when the decision is internal, mechanically reversible, and cannot change
  behavior, contracts, schema, security or operator-visible output.
- Emit `Ambiguities: <list|none>` / `Action: proceeding|asking user` before implementation.

### Contracts ownership (non-negotiable)

- **Every type/interface, constant/object and pure utility function MUST be defined in
  `packages/contracts`**, in the context-related namespace file
  (`<namespace>/<module>.types.ts`, `<namespace>/<module>.constants.ts` or
  `<namespace>/<module>.utils.ts`). If that context file does not exist, create it and export it
  from the namespace `index.ts`.
- Never declare these in a component, service, controller, route handler, worker processor, hook or
  package `index.ts`. The framework/data-access exceptions in
  [Constants, types and utilities](#constants-types-and-utilities) are the only permitted inline
  declarations.
- Before writing code, search `packages/contracts` for an existing module and extend it instead of
  duplicating. After writing code, run `pnpm lint`: `scripts/check-contracts.mjs` fails if any
  `*.types.ts`, `*.constants.ts` or `*.utils.ts` exists outside `packages/contracts`.

### The user owns Git

- Never run `git add`, `git commit`, `git commit --amend`, `git rebase`, `git reset` or `git push`
  unless the user explicitly asks for that exact operation. Leave changes in the working tree.

### On task completion

- **Always run `pnpm lint` before reporting done** (it also runs the architecture boundary check
  and the contracts ownership check). For a narrow change, the owning project's lint target is
  enough only if no type, constant or utility moved.
- If you added, moved or removed any type, constant or pure utility, confirm the final line
  `Contracts ownership OK ...` appears. A failure means the declaration must move into
  `packages/contracts` before the task is complete.
- **Do not run `pnpm build` on completion.** Run it only when the user explicitly asks, or when you
  are diagnosing a build-specific failure.

### No browser-based verification

- Do not start web/API to click through a feature, and do not add browser tests to prove a feature.
  Verify with `pnpm lint` plus the relevant `pnpm typecheck` and `pnpm test` targets. Report
  "no browser verification performed by policy" and leave visual review to the user.
- Run the Playwright e2e suite only when the user explicitly requests it in that turn.

### Code comments

- Prefer clear names and small functions. Comment only the module/function objective or a
  non-obvious invariant, usually one or two lines. Do not narrate code or restate types.

### Constants, types and utilities

- **`packages/contracts` is the single home for every constant, interface/type and pure utility in
  the workspace.** No other app or package may add a `.types.ts`, `.constants.ts` or `.utils.ts`
  file. If a name is needed by one app or one package, it still belongs in `contracts`; packages are
  public facades over it. `scripts/check-contracts.mjs` enforces this on every `pnpm lint`.
- Contracts is namespaced by logical module and by owning package:
  `packages/contracts/domain`, `market-data`, `trading-engine`, `adapters`, `observability`,
  `strategies`, `configuration`, plus the app-facing modules (`auth`, `jobs`, `issues`, `ui`, ...),
  `api` and `worker`. Each namespace has an `index.ts` barrel and is exposed as a package subpath
  (for example `@ai-trading/contracts/domain`, `@ai-trading/contracts/market-data`).
- **Context lookup procedure (do this before writing code):**
  1. Find the logical context: `domain`, `market-data`, `trading-engine`, `adapters`,
     `observability`, `strategies`, `configuration`, `api`, `worker`, or an app-facing module such
     as `auth`, `jobs`, `issues`, `coverage`, `settings`, `ui`.
  2. Search `packages/contracts/<context>/` for an existing `*.types.ts`, `*.constants.ts` or
     `*.utils.ts` that fits. Extend that file; do not create a near-duplicate.
  3. If the context namespace does not exist, create `packages/contracts/<context>/index.ts` and
     its module files. If the context exists but the module file does not, create
     `<context>/<module>.types.ts|constants.ts|utils.ts`.
  4. Export the new symbols from the context `index.ts`. Add the subpath to
     `packages/contracts/package.json` only for a new package namespace, and add the entry to the
     contracts build/tsconfig lists.
  5. Import from `@ai-trading/contracts/<context>` (or the root barrel for cross-context modules);
     never re-declare the symbol in the consuming app or package.
- **Dependency direction:** everything depends on `contracts`; `contracts` depends on no internal
  package. A package's `index.ts` re-exports its contracts namespace so existing imports keep
  working, while the package keeps only implementation (classes, processors, clients, evaluators,
  repositories, bootstrap code).
- Group related declarations instead of creating one file per symbol. Use the module name in the
  file name (`jobs.types.ts`, `jobs.constants.ts`, `jobs.utils.ts`) and merge small modules.
- Pure helpers move to a `.utils.ts` in the owning contracts namespace. If a helper needs a
  framework (Nest exception classes, Express request, React state), keep the helper beside that
  framework code and move only the data shapes it uses. Do not create a `.utils.ts` outside
  `contracts` even for a framework helper; leave the helper in its framework module instead.

**Allowed inline declarations (framework/data-access boundaries):**

- Nest DTO classes with class-validator/Swagger decorators, decorators themselves and controller
  route metadata stay in `apps/api`.
- React prop interfaces, component-local state/context types, and generated shadcn primitives in
  `apps/web/src/components/ui` keep their local declarations.
- Next.js `metadata`, route exports and `next.config.ts` stay in `apps/web`.
- API pagination cursor/page helpers that throw Nest `BadRequestException`, `request-meta` and
  `list-param`-style request parsing stay in `apps/api`.
- Drizzle table/index/relation definitions stay in `packages/database/schema`. Data-access
  repository files keep their row-shape interfaces and SQL column maps beside the queries that use
  them. CLI scripts (`seed`, `verify`, `migrate`) keep their option shapes and fixture constants.
- Test fixtures and test-only constants stay in `*.spec.ts`/`*.test.ts`/`fixtures`.
- `packages/configuration/env.ts` remains the runtime `env` object and startup guards;
  its schema, types and `validateEnv` live in `@ai-trading/contracts/configuration`.
- `NEXT_PUBLIC_SOCKET_URL` is read directly in `apps/web/src/lib/realtime.ts` because Next only
  inlines public env vars referenced in app source. Build tooling (`drizzle.config.ts`) and CI
  config may read `process.env` before the env module is available.

### Environment variables

- `packages/configuration/env.ts` exports the single `env` object. Read `env.DATABASE_URL`,
  `env.WEB_URL`, etc.; do not read `process.env` in app or package runtime code.
- `env` resolves each key lazily through `envSchema`, so importing a package never validates the
  full environment and tests can set a variable before first use. Add a new variable to
  `@ai-trading/contracts/configuration` (schema + default) and use it through `env`;
  `NEXT_PUBLIC_*` is the documented exception above.
- Nest `ConfigService` remains the injection seam for services that already use it; new code reads
  the `env` object. Do not introduce a second ad-hoc env object.

### Where new code goes

| You are adding | Put it in |
| --- | --- |
| Shared type/interface | `packages/contracts/<namespace>/<module>.types.ts` |
| Shared constant/label/option map | `packages/contracts/<namespace>/<module>.constants.ts` |
| Shared pure helper | `packages/contracts/<namespace>/<module>.utils.ts` |
| New logical context with no contracts folder | create `packages/contracts/<context>/index.ts` + module files, then add the subpath export/build entry |
| Package implementation | the owning package, importing its contracts namespace |
| App-only row/request alias | `packages/contracts/<api|worker>` or the data-access module |
| Framework-bound prop/DTO/decorator | beside the component/controller using it |
| New env variable | `packages/contracts/configuration/env.constants.ts`, read via `env` |

### Keep Swagger in sync

- Every new or changed endpoint must update Swagger in the same change: request DTOs get
  `@ApiProperty`, responses get a response DTO plus `@ApiOkResponse`/`@ApiCreatedResponse`, and
  path/query params get `@ApiParam`/`@ApiQuery`.
- The Swagger CLI plugin is not configured, so DTO properties are not inferred; add decorators
  explicitly.
- Protected controllers use `@ApiSessionAuth()`; only routes marked `@Public()` (currently
  `GET /health` and `POST /auth/login`) may omit it.

## Repo shape

- **17 Nx projects**: 3 apps (`web`, `api`, `worker`), 13 `packages/*`, and `tests`.
- `apps/web` is the only browser surface and talks to the API over HTTP; it never touches the DB.
- `apps/api` validates commands and coordinates workflows; `apps/worker` runs ingestion, backfills,
  maintenance and scheduled jobs.
- `packages/database` owns the Drizzle schema, migrations, repositories, seed and verify.
  `packages/configuration` owns the `env` object, validation and the `TRADING_MODE` startup guard.
  `packages/contracts` owns cross-app constants, types and pure utilities.
- One Git repo at the root. Do not add nested `.gitignore` files or run `git init` in subfolders;
  line endings are LF via the root `.gitattributes`.

## Build and dependency model

- Shared packages build with `tsup` to `dist/` (ESM + CJS + d.ts). **Apps and tests consume built
  output, not package source.** Nx `dependsOn: ["^build"]` enforces build order.
- There are deliberately **no tsconfig path aliases** for `@ai-trading/*`. Add a workspace
  dependency and build the package instead.
- `scripts/check-boundaries.mjs` enforces the architecture from the Nx graph and runs as part of
  `pnpm lint`. Its `allowedDependencies` map is the authoritative package contract; update it when
  adding a legitimate dependency.
- Rules: apps never depend on apps; packages/tests never depend on apps; `domain` has no internal
  deps; `strategies` -> `domain`, `trading-engine`; only `adapters` implements `execution-engine`
  broker ports; no package imports NestJS/Next.js/React.

## Commands

```bash
pnpm install
cp .env.example .env          # set DATABASE_URL, SEED_OPERATOR_*, CONFIG_ENCRYPTION_KEY
pnpm docker:up                # Redis Stack only; PostgreSQL is external
pnpm db:migrate && pnpm db:seed && pnpm db:verify
pnpm dev                      # builds all packages, then web:3000, api:8000, worker
```

- On completion run `pnpm lint` (it also runs the boundary check); add `pnpm typecheck`/`pnpm test`
  for the changed area. `pnpm format` is optional. **Do not run `pnpm build` unless requested or
  debugging a build failure.**
- `pnpm dev` runs the three apps, not package watchers. Stop it before starting a single app;
  `pnpm ports` inspects 3000/8000 and `pnpm dev:stop` clears stale listeners.
- Single project: `pnpm nx run-many -t typecheck -p <project>` (or `pnpm nx <target> <project>`).
  Single test file: `pnpm --filter @ai-trading/<package> test -- path/to/file.test.ts`.
- Package watcher: `pnpm --filter @ai-trading/<package> dev`.
- Integration tests: `pnpm --filter @ai-trading/tests test:integration` (starts `postgres:17-alpine`
  via testcontainers, so Docker must be running; independent of the runtime DB).
- Broker contracts: `pnpm --filter @ai-trading/tests test:broker-contracts`.
- E2E (only on explicit request): `pnpm --filter @ai-trading/tests test:e2e`.
- DB: `pnpm db:generate`, `db:migrate`, `db:seed`, `db:verify`, `db:studio`. `db:push` is for
  disposable local databases only — never shared or production.

## Environment and runtime

- The root `.env` is the single source of truth. `apps/*/src/bootstrap-env.ts` and the database
  package's `load-env.ts` load it; inline env vars win.
- `packages/database/client.ts` reads `DATABASE_URL` at **import time**. Anything importing the DB
  package must load `.env` first, or the import throws.
- PostgreSQL is external (`DATABASE_URL` only). Redis comes from `pnpm docker:up`.
- `TRADING_MODE` defaults to `offline`. The API and worker call `assertResearchMode()` at startup
  and refuse anything except `offline`, `research` or `backtesting`. The API also refuses to start
  if an active account is not in one of those modes.
- API base is `http://localhost:8000/api/v1`; Swagger is `/api/docs`. Global `SessionAuthGuard`
  protects every route; `@Public()` is only for `GET /health` and `POST /auth/login`.
- `JWT_SECRET`/`JWT_EXPIRES_IN` exist but are unused; auth uses Argon2id + opaque sessions.
- Provider jobs with missing Upstox credentials complete as `succeeded` with
  `result.skipped=true` — that is expected, not a failure.

## Database and migrations

- Migrations are numbered SQL files in `packages/database/migrations/` (`0000`–`0028`). The runner
  records SHA-256 checksums and refuses to run if an applied file changed.
- **Never edit an applied migration**; add a new numbered file. `0001`–`0028` are hand-written
  custom SQL, so point future `drizzle-kit generate` runs at a fresh directory or rename the output
  to the next free number.
- FKs, partial/BRIN indexes, partitions, triggers and the materialized view live in explicit SQL;
  Drizzle schema files cover tables, checks and simple indexes.
- `pnpm db:seed` builds `@ai-trading/domain` first. Running `tsx seed.ts` directly can fail on stale
  package output.
- `pnpm db:verify` expects 60 logical tables, 1 materialized view, >=63 candle partitions, >=15
  quote partitions, the R3 evaluation and R4 backtest tables/indexes, exactly one runnable `orb-15m`
  version active and bound to parameter, risk, cost and slippage configuration, exactly one NIFTY 50
  index, 0 live orders, and a parameters binding for every strategy version.

## Framework quirks

- **Next.js 16 is not the Next.js most training data assumes.** Read `apps/web/AGENTS.md` and the
  bundled docs in `apps/web/node_modules/next/dist/docs/` before framework-level changes. Next 16
  uses `src/proxy.ts`, not `middleware`.
- `apps/web/AGENTS.md` is regenerated by `next dev`; keep it committed rather than deleting it from
  a diff.
- The web build must run with `NODE_ENV=production` (already set in the package script); Next 16
  fails to prerender `_global-error` in development mode.
- Toolchain is split: TypeScript 5.9 for web/packages/tests, 6.0 for Nest apps; Vitest 3 for
  web/packages/tests, Vitest 4 for Nest apps. Check the local package before copying config.
- API/worker contain placeholder modules for orders, positions, risk, trading, reports,
  notifications and market-data. They are **not imported** into `AppModule`; do not describe them as
  active API surface or add order routes in R2–R4. Backtests is an active module and route group.

## Verification gotchas

- Nx caches `build`/`typecheck`/`lint`/`test`. If a change seems ignored, rerun with
  `--skip-nx-cache` before debugging.
- A successful HTTP fetch is not "complete" data: only strict coverage can declare completeness (see
  `docs/operations/system-issues.md`).
- The R2 calendar is a fixture with provisional rows; do not treat it as an authoritative exchange
  calendar until the open checks in `docs/operations/implementation-notes.md` close.

## Source of truth

- `context/` — authoritative specs (R1/R2 plans, architecture, ORB strategy, risk, execution,
  backtesting, roadmap) and `current-implementation.md`, the as-built R1–R4 snapshot.
- `docs/architecture/` — architecture summary and ADR 0001.
- `docs/operations/` — runbooks, implementation notes, R2 data-quality rules, catalog status.
- `README.md` — quick start, URLs and repository policy.
