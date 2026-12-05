import { UnprocessableEntityException } from '@nestjs/common';
import { assessCoverageReadiness } from '@ai-trading/domain';
import type { InstrumentCoverageReadiness } from '@ai-trading/domain';
import type { EvaluationInstrumentList } from '@ai-trading/contracts';
import {
  getCoverageInRange,
  getNifty50IndexInstruments,
  getProviderOmissionsInRange,
  getSyncTargetEquities,
} from '@ai-trading/database';

/** Shared strict-coverage readiness for R3 evaluation and R4 backtest creation. */
export async function researchCoverageReadiness(
  instrumentIds: string[],
  fromDate: string,
  toDate: string,
  tradingDays: string[],
) {
  const [coverage, omissions] = await Promise.all([
    getCoverageInRange(instrumentIds, fromDate, toDate),
    getProviderOmissionsInRange(instrumentIds, fromDate, toDate),
  ]);

  const coverageById = new Map<
    string,
    {
      tradingDate: string;
      expectedBars: number | null;
      storedBars: number | null;
    }[]
  >();
  for (const row of coverage) {
    const list = coverageById.get(row.instrumentId) ?? [];
    list.push(row);
    coverageById.set(row.instrumentId, list);
  }
  const omissionsById = new Map<string, string[]>();
  for (const row of omissions) {
    const list = omissionsById.get(row.instrumentId) ?? [];
    list.push(row.tradingDate);
    omissionsById.set(row.instrumentId, list);
  }

  const readinessById = new Map<string, InstrumentCoverageReadiness>();
  for (const instrumentId of instrumentIds) {
    readinessById.set(
      instrumentId,
      assessCoverageReadiness({
        tradingDays,
        coverage: coverageById.get(instrumentId) ?? [],
        providerGapDates: omissionsById.get(instrumentId) ?? [],
      }),
    );
  }
  return { readinessById };
}

/** Every sync-target equity with its range readiness, plus the NIFTY 50 index rows. */
export async function researchInstrumentEligibility(
  fromDate: string,
  toDate: string,
  tradingDays: string[],
): Promise<EvaluationInstrumentList> {
  const equities = await getSyncTargetEquities();
  const indexInstruments = await getNifty50IndexInstruments();
  const index = indexInstruments.length === 1 ? indexInstruments[0]! : null;

  const ids = [
    ...equities.map((equity) => equity.id),
    ...(index ? [index.id] : []),
  ];
  const { readinessById } = await researchCoverageReadiness(
    ids,
    fromDate,
    toDate,
    tradingDays,
  );

  const instruments = equities.map((equity) => {
    const readiness = readinessById.get(equity.id)!;
    return {
      id: equity.id,
      symbol: equity.symbol,
      name: equity.name,
      ...readiness,
      selectable:
        readiness.status === 'eligible' ||
        readiness.status === 'eligible_with_provider_gaps',
    };
  });
  const indexReadiness = index ? readinessById.get(index.id)! : null;

  return {
    fromDate,
    toDate,
    tradingDays: tradingDays.length,
    eligibleCount: instruments.filter((instrument) => instrument.selectable)
      .length,
    instruments,
    index:
      index && indexReadiness
        ? {
            id: index.id,
            symbol: index.symbol,
            status: indexReadiness.status,
            tradingDays: indexReadiness.tradingDays,
            completeDays: indexReadiness.completeDays,
            providerGapDays: indexReadiness.providerGapDays,
            unresolvedDays: indexReadiness.unresolvedDays,
          }
        : {
            id: null,
            symbol: null,
            status: 'no_data',
            tradingDays: tradingDays.length,
            completeDays: 0,
            providerGapDays: 0,
            unresolvedDays: tradingDays.length,
          },
  };
}

/** Sync-target equities with complete coverage, plus the pinned NIFTY 50 index. */
export async function resolveResearchUniverse(
  instrumentIds: string[] | undefined,
  fromDate: string,
  toDate: string,
  tradingDays: string[],
) {
  const equities = await getSyncTargetEquities();
  const byId = new Map(equities.map((equity) => [equity.id, equity]));
  const requestedInput = [...new Set(instrumentIds ?? [])];

  const unknown = requestedInput.filter((id) => !byId.has(id));
  if (unknown.length > 0) {
    throw new UnprocessableEntityException({
      statusCode: 422,
      message:
        'Every requested instrument must be an active sync-target equity',
      instrumentIds: unknown,
    });
  }

  const { readinessById } = await researchCoverageReadiness(
    equities.map((equity) => equity.id),
    fromDate,
    toDate,
    tradingDays,
  );
  const isSelectable = (id: string) => {
    const status = readinessById.get(id)?.status;
    return status === 'eligible' || status === 'eligible_with_provider_gaps';
  };

  const eligible = equities.filter((equity) => isSelectable(equity.id));
  if (eligible.length === 0) {
    throw new UnprocessableEntityException(
      'No fully covered sync-target equity is available for this date range',
    );
  }

  const requested =
    requestedInput.length > 0
      ? requestedInput
      : eligible.map((equity) => equity.id);

  const ineligible = requested.filter((id) => !isSelectable(id));
  if (ineligible.length > 0) {
    throw new UnprocessableEntityException({
      statusCode: 422,
      message:
        'Every requested instrument must be fully covered for the range; classified provider omissions are exempt',
      instruments: ineligible.map((id) => {
        const equity = byId.get(id);
        const readiness = readinessById.get(id);
        return {
          id,
          symbol: equity?.symbol ?? null,
          status: readiness?.status ?? 'no_data',
          unresolvedDays: readiness?.unresolvedDays ?? 0,
          firstUnresolvedDate: readiness?.firstUnresolvedDate ?? null,
          lastUnresolvedDate: readiness?.lastUnresolvedDate ?? null,
        };
      }),
    });
  }

  const resolved = requested
    .map((id) => byId.get(id)!)
    .sort((a, b) => a.symbol.localeCompare(b.symbol))
    .map((equity) => ({ id: equity.id, symbol: equity.symbol }));

  const indexInstruments = await getNifty50IndexInstruments();
  if (indexInstruments.length !== 1) {
    throw new UnprocessableEntityException(
      'Exactly one NIFTY 50 index instrument is required for market confirmation',
    );
  }
  const index = indexInstruments[0]!;

  const excluded =
    requestedInput.length > 0
      ? []
      : equities
          .filter((equity) => !isSelectable(equity.id))
          .map((equity) => ({
            id: equity.id,
            symbol: equity.symbol,
            reason:
              readinessById.get(equity.id)?.status === 'no_data'
                ? 'no_coverage'
                : 'incomplete_coverage',
          }));

  return {
    market: { id: index.id, symbol: index.symbol, exchange: index.exchange },
    requestedIds: requested,
    resolved,
    excluded,
  };
}
