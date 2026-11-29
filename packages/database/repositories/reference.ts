import { and, asc, desc, eq, gte, ilike, inArray, lte, ne, or, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { db } from '../client.js';
import { buildTradingCalendarFixtureRows } from '../fixtures/calendar.js';
import {
  corporateActions,
  exchanges,
  instrumentDataStatus,
  instrumentDayCoverage,
  instrumentProviderMappings,
  instruments,
  providers,
  rawProviderPayloads,
  tradingCalendar,
} from '../schema/index.js';
import { countInstrumentCriticalIssues } from './issues.js';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function listInstruments(filters: {
  search?: string;
  segment?: string;
  activeOnly?: boolean;
  syncTarget?: boolean;
  limit: number;
  offset: number;
}) {
  const conditions = [];
  if (filters.search) {
    const term = `%${filters.search.trim()}%`;
    const searchCondition = or(
      ilike(instruments.tradingSymbol, term),
      ilike(instruments.name, term),
    );
    if (searchCondition) conditions.push(searchCondition);
  }
  if (filters.segment) conditions.push(eq(instruments.segment, filters.segment));
  if (filters.activeOnly !== false) conditions.push(eq(instruments.isActive, true));
  if (filters.syncTarget !== undefined) {
    conditions.push(eq(instruments.isSyncTarget, filters.syncTarget));
  }

  const [items, totalRows] = await Promise.all([
    db
      .select({
        id: instruments.id,
        exchangeId: instruments.exchangeId,
        exchangeCode: exchanges.code,
        tradingSymbol: instruments.tradingSymbol,
        name: instruments.name,
        shortName: instruments.shortName,
        isin: instruments.isin,
        segment: instruments.segment,
        instrumentType: instruments.instrumentType,
        tickSize: instruments.tickSize,
        freezeQuantity: instruments.freezeQuantity,
        isActive: instruments.isActive,
        isSyncTarget: instruments.isSyncTarget,
        listedOn: instruments.listedOn,
        delistedOn: instruments.delistedOn,
        mappingCount: sql<number>`(
          select count(*)::int from instrument_provider_mappings m
          where m.instrument_id = "instruments"."id"
        )`,
      })
      .from(instruments)
      .innerJoin(exchanges, eq(exchanges.id, instruments.exchangeId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(instruments.tradingSymbol), asc(instruments.id))
      .limit(filters.limit)
      .offset(filters.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(instruments)
      .innerJoin(exchanges, eq(exchanges.id, instruments.exchangeId))
      .where(conditions.length > 0 ? and(...conditions) : undefined),
  ]);

  return { items, total: totalRows[0]?.total ?? 0 };
}

export async function getInstrument(id: string) {
  const rows = await db
    .select({
      id: instruments.id,
      exchangeId: instruments.exchangeId,
      exchangeCode: exchanges.code,
      tradingSymbol: instruments.tradingSymbol,
      name: instruments.name,
      shortName: instruments.shortName,
      isin: instruments.isin,
      segment: instruments.segment,
      instrumentType: instruments.instrumentType,
      tickSize: instruments.tickSize,
      freezeQuantity: instruments.freezeQuantity,
      isActive: instruments.isActive,
      listedOn: instruments.listedOn,
      delistedOn: instruments.delistedOn,
    })
    .from(instruments)
    .innerJoin(exchanges, eq(exchanges.id, instruments.exchangeId))
    .where(eq(instruments.id, id))
    .limit(1);
  return rows[0] ?? null;
}

/** Unpaginated: an instrument has a small, fixed set of provider mappings. */
export async function listInstrumentMappings(instrumentId: string) {
  return db
    .select({
      id: instrumentProviderMappings.id,
      providerId: instrumentProviderMappings.providerId,
      providerCode: providers.code,
      providerName: providers.name,
      externalKey: instrumentProviderMappings.externalKey,
      exchangeToken: instrumentProviderMappings.exchangeToken,
      providerSymbol: instrumentProviderMappings.providerSymbol,
      providerSegment: instrumentProviderMappings.providerSegment,
      isPrimary: instrumentProviderMappings.isPrimary,
      validFrom: instrumentProviderMappings.validFrom,
      validTo: instrumentProviderMappings.validTo,
    })
    .from(instrumentProviderMappings)
    .innerJoin(providers, eq(providers.id, instrumentProviderMappings.providerId))
    .where(eq(instrumentProviderMappings.instrumentId, instrumentId))
    .orderBy(desc(instrumentProviderMappings.validFrom), desc(instrumentProviderMappings.id));
}

export async function listCorporateActions(
  instrumentId: string,
  page: { limit: number; offset: number },
) {
  const [items, totalRows] = await Promise.all([
    db
      .select({
        id: corporateActions.id,
        instrumentId: corporateActions.instrumentId,
        symbol: instruments.tradingSymbol,
        actionType: corporateActions.actionType,
        exDate: corporateActions.exDate,
        ratioNumerator: corporateActions.ratioNumerator,
        ratioDenominator: corporateActions.ratioDenominator,
        dividendPerShare: corporateActions.dividendPerShare,
        priceAdjustmentFactor: corporateActions.priceAdjustmentFactor,
        volumeAdjustmentFactor: corporateActions.volumeAdjustmentFactor,
        source: corporateActions.source,
        status: corporateActions.status,
        notes: corporateActions.notes,
      })
      .from(corporateActions)
      .innerJoin(instruments, eq(instruments.id, corporateActions.instrumentId))
      .where(eq(corporateActions.instrumentId, instrumentId))
      .orderBy(desc(corporateActions.exDate), desc(corporateActions.id))
      .limit(page.limit)
      .offset(page.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(corporateActions)
      .where(eq(corporateActions.instrumentId, instrumentId)),
  ]);

  return { items, total: totalRows[0]?.total ?? 0 };
}

export async function listTradingCalendar(filters: {
  from?: string;
  to?: string;
  exchangeCode?: string;
}) {
  const conditions = [];
  if (filters.from) conditions.push(gte(tradingCalendar.tradingDate, filters.from));
  if (filters.to) conditions.push(lte(tradingCalendar.tradingDate, filters.to));
  if (filters.exchangeCode) conditions.push(eq(exchanges.code, filters.exchangeCode));

  return db
    .select({
      id: tradingCalendar.id,
      exchangeCode: exchanges.code,
      tradingDate: tradingCalendar.tradingDate,
      isTradingDay: tradingCalendar.isTradingDay,
      sessionOpen: tradingCalendar.sessionOpen,
      sessionClose: tradingCalendar.sessionClose,
      sessionBreaks: tradingCalendar.sessionBreaks,
      description: tradingCalendar.description,
    })
    .from(tradingCalendar)
    .innerJoin(exchanges, eq(exchanges.id, tradingCalendar.exchangeId))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(tradingCalendar.tradingDate))
    .limit(800);
}

export async function findProviderByCode(code: string) {
  const rows = await db.select().from(providers).where(eq(providers.code, code)).limit(1);
  return rows[0] ?? null;
}

export async function findProviderById(id: string) {
  const rows = await db.select().from(providers).where(eq(providers.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function findExchangeByCode(code: string) {
  const rows = await db.select().from(exchanges).where(eq(exchanges.code, code)).limit(1);
  return rows[0] ?? null;
}

export async function findProviderMapping(instrumentId: string, providerId: string) {
  const rows = await db
    .select()
    .from(instrumentProviderMappings)
    .where(
      and(
        eq(instrumentProviderMappings.instrumentId, instrumentId),
        eq(instrumentProviderMappings.providerId, providerId),
      ),
    )
    .orderBy(desc(instrumentProviderMappings.isPrimary), desc(instrumentProviderMappings.validFrom))
    .limit(1);
  return rows[0] ?? null;
}

export async function createRawProviderPayload(values: {
  providerId: string;
  endpoint: string;
  requestFingerprint: string;
  requestParams: Record<string, unknown> | null;
  payload: unknown;
  payloadBytes: number;
  payloadSha256: string;
  retentionClass: string;
  expiresAt: Date | null;
}) {
  const [created] = await db
    .insert(rawProviderPayloads)
    .values({
      id: uuidv7(),
      providerId: values.providerId,
      endpoint: values.endpoint,
      requestFingerprint: values.requestFingerprint,
      requestParams: values.requestParams,
      payload: values.payload as Record<string, unknown> | unknown[],
      payloadBytes: values.payloadBytes,
      payloadSha256: values.payloadSha256,
      fetchedAt: new Date(),
      retentionClass: values.retentionClass,
      expiresAt: values.expiresAt,
    })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  const existing = await db
    .select()
    .from(rawProviderPayloads)
    .where(
      and(
        eq(rawProviderPayloads.providerId, values.providerId),
        eq(rawProviderPayloads.requestFingerprint, values.requestFingerprint),
        eq(rawProviderPayloads.payloadSha256, values.payloadSha256),
      ),
    )
    .limit(1);
  if (!existing[0]) throw new Error('Raw payload conflict could not be resolved');
  return existing[0];
}

export interface InstrumentMasterRow {
  externalKey: string;
  exchangeCode: string;
  tradingSymbol: string;
  name: string;
  shortName: string | null;
  isin: string | null;
  segment: string;
  instrumentType: string;
  tickSize: string;
  freezeQuantity: string | null;
  exchangeToken: string | null;
  providerSymbol: string | null;
  providerSegment: string | null;
}

const R2_SEGMENTS = new Set(['NSE_EQ', 'NSE_INDEX']);
const R2_TYPES = new Set(['EQ', 'BE', 'INDEX']);

export function isR2Instrument(
  segment: string | null | undefined,
  instrumentType: string | null | undefined,
): boolean {
  return Boolean(
    segment && instrumentType && R2_SEGMENTS.has(segment) && R2_TYPES.has(instrumentType),
  );
}

/** Upstox expresses tick size in paise; canonical instruments store rupees. */
export function paiseToTickSize(value: number | null | undefined, fallback = '0.05'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  const rupees = value / 100;
  if (!(rupees > 0) || rupees > 100) return fallback;
  return rupees.toFixed(4);
}

export async function findInstrumentByIsin(isin: string) {
  const rows = await db
    .select({ id: instruments.id })
    .from(instruments)
    .where(eq(instruments.isin, isin.toUpperCase()))
    .limit(1);
  return rows[0] ?? null;
}

export async function findInstrumentBySymbol(
  exchangeId: string,
  segment: string,
  tradingSymbol: string,
) {
  const rows = await db
    .select({ id: instruments.id })
    .from(instruments)
    .where(
      and(
        eq(instruments.exchangeId, exchangeId),
        eq(instruments.segment, segment),
        eq(instruments.tradingSymbol, tradingSymbol),
        eq(instruments.isActive, true),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

async function resolveInstrument(
  tx: Transaction,
  providerId: string,
  exchangeId: string,
  row: InstrumentMasterRow,
): Promise<{ id: string; created: boolean }> {
  const mapping = await tx
    .select({ instrumentId: instrumentProviderMappings.instrumentId })
    .from(instrumentProviderMappings)
    .where(
      and(
        eq(instrumentProviderMappings.providerId, providerId),
        eq(instrumentProviderMappings.externalKey, row.externalKey),
      ),
    )
    .limit(1);
  if (mapping[0]) return { id: mapping[0].instrumentId, created: false };

  if (row.isin) {
    const byIsin = await tx
      .select({ id: instruments.id })
      .from(instruments)
      .where(eq(instruments.isin, row.isin.toUpperCase()))
      .limit(1);
    if (byIsin[0]) return { id: byIsin[0].id, created: false };
  }

  const bySymbol = await tx
    .select({ id: instruments.id })
    .from(instruments)
    .where(
      and(
        eq(instruments.exchangeId, exchangeId),
        eq(instruments.segment, row.segment),
        eq(instruments.tradingSymbol, row.tradingSymbol),
        eq(instruments.isActive, true),
      ),
    )
    .limit(1);
  if (bySymbol[0]) return { id: bySymbol[0].id, created: false };

  const [created] = await tx
    .insert(instruments)
    .values({
      id: uuidv7(),
      exchangeId,
      tradingSymbol: row.tradingSymbol,
      name: row.name,
      shortName: row.shortName,
      isin: row.isin,
      segment: row.segment,
      instrumentType: row.instrumentType,
      tickSize: row.tickSize,
      freezeQuantity: row.freezeQuantity,
      isActive: true,
      listedOn: null,
    })
    .returning({ id: instruments.id });
  return { id: created!.id, created: true };
}

/**
 * Reference sync is mapping-first. The NIFTY 50 index proves why: the provider
 * symbol is NIFTY while the canonical seed symbol is NIFTY 50, so symbol-only
 * matching would create a duplicate index.
 */
export async function upsertInstrumentMasterRows(
  providerId: string,
  rows: InstrumentMasterRow[],
  options: { indexTickFallback?: string; safetyCap?: number } = {},
): Promise<{
  instruments: number;
  mappings: number;
  skipped: number;
  excluded: number;
  limited: number;
}> {
  let instrumentsWritten = 0;
  let mappingsWritten = 0;
  let skipped = 0;
  let excluded = 0;

  const filtered = rows.filter((row) => {
    if (!isR2Instrument(row.segment, row.instrumentType)) {
      excluded += 1;
      return false;
    }
    return true;
  });
  const cap = options.safetyCap ?? 20_000;
  const limited = Math.max(0, filtered.length - cap);
  const scoped = filtered.slice(0, cap);

  await db.transaction(async (tx) => {
    for (const row of scoped) {
      const exchange = await tx
        .select({ id: exchanges.id })
        .from(exchanges)
        .where(eq(exchanges.code, row.exchangeCode))
        .limit(1);
      if (!exchange[0]) {
        skipped += 1;
        continue;
      }

      const resolved = await resolveInstrument(tx, providerId, exchange[0].id, row);
      const instrumentId = resolved.id;
      if (resolved.created) instrumentsWritten += 1;

      const tickSize =
        row.instrumentType === 'INDEX'
          ? row.tickSize || options.indexTickFallback || '0.0500'
          : row.tickSize;

      await tx
        .update(instruments)
        .set({
          name: row.name,
          shortName: row.shortName,
          isin: row.isin,
          segment: row.segment,
          instrumentType: row.instrumentType,
          tickSize,
          freezeQuantity: row.freezeQuantity,
          updatedAt: new Date(),
        })
        .where(eq(instruments.id, instrumentId));

      // A provider can change an instrument key (for example after an ISIN
      // change). Retire the old primary before attaching the new key so the
      // instrument never keeps two primary mappings.
      await tx
        .update(instrumentProviderMappings)
        .set({ isPrimary: false, validTo: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(instrumentProviderMappings.instrumentId, instrumentId),
            eq(instrumentProviderMappings.providerId, providerId),
            eq(instrumentProviderMappings.isPrimary, true),
            ne(instrumentProviderMappings.externalKey, row.externalKey),
          ),
        );

      const existingMapping = await tx
        .select()
        .from(instrumentProviderMappings)
        .where(
          and(
            eq(instrumentProviderMappings.providerId, providerId),
            eq(instrumentProviderMappings.externalKey, row.externalKey),
          ),
        )
        .limit(1);

      if (existingMapping[0]) {
        if (existingMapping[0].instrumentId !== instrumentId) {
          await tx
            .update(instrumentProviderMappings)
            .set({ isPrimary: false, validTo: new Date(), updatedAt: new Date() })
            .where(eq(instrumentProviderMappings.id, existingMapping[0].id));
          await tx.insert(instrumentProviderMappings).values({
            id: uuidv7(),
            instrumentId,
            providerId,
            externalKey: row.externalKey,
            exchangeToken: row.exchangeToken,
            providerSymbol: row.providerSymbol,
            providerSegment: row.providerSegment,
            isPrimary: true,
            validFrom: new Date(),
            validTo: null,
          });
          mappingsWritten += 1;
        } else {
          await tx
            .update(instrumentProviderMappings)
            .set({
              exchangeToken: row.exchangeToken,
              providerSymbol: row.providerSymbol,
              providerSegment: row.providerSegment,
              isPrimary: true,
              validTo: null,
              updatedAt: new Date(),
            })
            .where(eq(instrumentProviderMappings.id, existingMapping[0].id));
        }
      } else {
        await tx.insert(instrumentProviderMappings).values({
          id: uuidv7(),
          instrumentId,
          providerId,
          externalKey: row.externalKey,
          exchangeToken: row.exchangeToken,
          providerSymbol: row.providerSymbol,
          providerSegment: row.providerSegment,
          isPrimary: true,
          validFrom: new Date(),
          validTo: null,
        });
        mappingsWritten += 1;
      }
    }
  });

  return {
    instruments: instrumentsWritten,
    mappings: mappingsWritten,
    skipped,
    excluded,
    limited,
  };
}

export async function syncTradingCalendarFixture(
  exchangeId: string,
  providerId: string,
  years: number[],
): Promise<number> {
  const rows: (typeof tradingCalendar.$inferInsert)[] =
    buildTradingCalendarFixtureRows({ exchangeId, providerId, years }).map((row) => ({
      id: uuidv7(),
      ...row,
    }));

  if (rows.length > 0) {
    await db
      .insert(tradingCalendar)
      .values(rows)
      .onConflictDoUpdate({
        target: [tradingCalendar.exchangeId, tradingCalendar.tradingDate],
        set: {
          isTradingDay: sql`excluded.is_trading_day`,
          sessionOpen: sql`excluded.session_open`,
          sessionClose: sql`excluded.session_close`,
          sessionBreaks: sql`excluded.session_breaks`,
          description: sql`excluded.description`,
          sourceProviderId: sql`excluded.source_provider_id`,
          updatedAt: new Date(),
        },
      });
  }
  return rows.length;
}

/**
 * A calendar sync can turn a date into a holiday. Coverage rows and the
 * coverage-owned findings for those dates are projections of the calendar, so
 * they are removed rather than left as stale evidence.
 */
export async function pruneNonTradingProjections(): Promise<{
  coverageRows: number;
  issues: number;
}> {
  const coverage = await db.execute<{ instrument_id: string }>(sql`
    delete from instrument_day_coverage c
    using trading_calendar tc, instruments i
    where c.instrument_id = i.id
      and i.exchange_id = tc.exchange_id
      and c.trading_date = tc.trading_date
      and not tc.is_trading_day
    returning c.instrument_id
  `);
  const issues = await db.execute<{ id: string }>(sql`
    delete from system_issues si
    using trading_calendar tc, instruments i
    where si.instrument_id = i.id
      and i.exchange_id = tc.exchange_id
      and si.source = 'validation'
      and si.kind in ('missing_bar', 'gap', 'coverage_shortfall', 'partial_bar')
      and si.payload->>'tradingDate' = tc.trading_date::text
      and not tc.is_trading_day
    returning si.id
  `);
  return { coverageRows: coverage.length, issues: issues.length };
}

// ---------------------------------------------------------------------------
// R2 reference, catalog and corporate actions
// ---------------------------------------------------------------------------

export async function listInstrumentCatalog(filters: {
  fetchStatus?: string;
  dataStatus?: string;
  search?: string;
  limit: number;
  offset: number;
}) {
  const conditions = [eq(instruments.isSyncTarget, true)];
  if (filters.fetchStatus)
    conditions.push(eq(instrumentDataStatus.fetchStatus, filters.fetchStatus));
  if (filters.dataStatus) conditions.push(eq(instrumentDataStatus.dataStatus, filters.dataStatus));
  if (filters.search) {
    const term = `%${filters.search.trim()}%`;
    const searchCondition = or(
      ilike(instruments.tradingSymbol, term),
      ilike(instruments.name, term),
    );
    if (searchCondition) conditions.push(searchCondition);
  }

  const [items, totalRows] = await Promise.all([
    db
      .select({
        instrumentId: instruments.id,
        symbol: instruments.tradingSymbol,
        name: instruments.name,
        isin: instruments.isin,
        segment: instruments.segment,
        instrumentType: instruments.instrumentType,
        tickSize: instruments.tickSize,
        isActive: instruments.isActive,
        listedOn: instruments.listedOn,
        delistedOn: instruments.delistedOn,
        targetFrom: instrumentDataStatus.targetFrom,
        targetTo: instrumentDataStatus.targetTo,
        fetchStatus: instrumentDataStatus.fetchStatus,
        dataStatus: instrumentDataStatus.dataStatus,
        expectedDays: instrumentDataStatus.expectedDays,
        completeDays: instrumentDataStatus.completeDays,
        partialDays: instrumentDataStatus.partialDays,
        missingDays: instrumentDataStatus.missingDays,
        openCriticalIssues: instrumentDataStatus.openCriticalIssues,
        openWarningIssues: sql<number>`(
          select count(*)::int from system_issues si
          where si.instrument_id = "instruments"."id" and si.severity = 'warning'
        )`,
        lastSuccessAt: instrumentDataStatus.lastSuccessAt,
        computedAt: instrumentDataStatus.computedAt,
        activeJobId: sql<string | null>`(
          select j.id from job_runs j
          where j.instrument_id = "instruments"."id"
            and j.job_name = 'historical-backfill'
            and j.status in ('queued', 'running')
          order by j.created_at desc
          limit 1
        )`,
        activeRecomputeJobId: sql<string | null>`(
          select j.id from job_runs j
          where j.instrument_id = "instruments"."id"
            and j.job_name = 'coverage-recompute'
            and j.status in ('queued', 'running')
          order by j.created_at desc
          limit 1
        )`,
        mappingCount: sql<number>`(
          select count(*)::int from instrument_provider_mappings m
          where m.instrument_id = "instruments"."id" and m.is_primary
        )`,
      })
      .from(instruments)
      .leftJoin(instrumentDataStatus, eq(instrumentDataStatus.instrumentId, instruments.id))
      .where(and(...conditions))
      .orderBy(asc(instruments.tradingSymbol), asc(instruments.id))
      .limit(filters.limit)
      .offset(filters.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(instruments)
      .leftJoin(instrumentDataStatus, eq(instrumentDataStatus.instrumentId, instruments.id))
      .where(and(...conditions)),
  ]);

  return { items, total: totalRows[0]?.total ?? 0 };
}

export async function getInstrumentStatusDetail(instrumentId: string) {
  const rows = await db
    .select({
      instrumentId: instruments.id,
      symbol: instruments.tradingSymbol,
      name: instruments.name,
      isin: instruments.isin,
      segment: instruments.segment,
      instrumentType: instruments.instrumentType,
      tickSize: instruments.tickSize,
      isActive: instruments.isActive,
      listedOn: instruments.listedOn,
      delistedOn: instruments.delistedOn,
      targetFrom: instrumentDataStatus.targetFrom,
      targetTo: instrumentDataStatus.targetTo,
      fetchStatus: instrumentDataStatus.fetchStatus,
      dataStatus: instrumentDataStatus.dataStatus,
      expectedDays: instrumentDataStatus.expectedDays,
      completeDays: instrumentDataStatus.completeDays,
      partialDays: instrumentDataStatus.partialDays,
      missingDays: instrumentDataStatus.missingDays,
      openCriticalIssues: instrumentDataStatus.openCriticalIssues,
      openWarningIssues: sql<number>`(
        select count(*)::int from system_issues si
        where si.instrument_id = "instruments"."id" and si.severity = 'warning'
      )`,
      lastSuccessAt: instrumentDataStatus.lastSuccessAt,
      computedAt: instrumentDataStatus.computedAt,
      activeJobId: sql<string | null>`(
        select j.id from job_runs j
        where j.instrument_id = "instruments"."id"
          and j.job_name = 'historical-backfill'
          and j.status in ('queued', 'running')
        order by j.created_at desc
        limit 1
      )`,
      activeRecomputeJobId: sql<string | null>`(
        select j.id from job_runs j
        where j.instrument_id = "instruments"."id"
          and j.job_name = 'coverage-recompute'
          and j.status in ('queued', 'running')
        order by j.created_at desc
        limit 1
      )`,
      mappingCount: sql<number>`(
        select count(*)::int from instrument_provider_mappings m
        where m.instrument_id = "instruments"."id" and m.is_primary
      )`,
    })
    .from(instruments)
    .leftJoin(instrumentDataStatus, eq(instrumentDataStatus.instrumentId, instruments.id))
    .where(eq(instruments.id, instrumentId))
    .limit(1);
  const status = rows[0];
  if (!status) return null;

  const months = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${instrumentDayCoverage.tradingDate}), 'YYYY-MM')`,
      complete: sql<number>`count(*) filter (where ${instrumentDayCoverage.storedBars} = ${instrumentDayCoverage.expectedBars})::int`,
      partial: sql<number>`count(*) filter (where ${instrumentDayCoverage.storedBars} > 0 and ${instrumentDayCoverage.storedBars} < ${instrumentDayCoverage.expectedBars})::int`,
      missing: sql<number>`count(*) filter (where ${instrumentDayCoverage.storedBars} = 0)::int`,
    })
    .from(instrumentDayCoverage)
    .where(
      status.targetFrom && status.targetTo
        ? and(
            eq(instrumentDayCoverage.instrumentId, instrumentId),
            gte(instrumentDayCoverage.tradingDate, status.targetFrom),
            lte(instrumentDayCoverage.tradingDate, status.targetTo),
          )
        : eq(instrumentDayCoverage.instrumentId, instrumentId),
    )
    .groupBy(sql`date_trunc('month', ${instrumentDayCoverage.tradingDate})`)
    .orderBy(sql`date_trunc('month', ${instrumentDayCoverage.tradingDate})`);

  return { ...status, months };
}

export async function createInstrumentStatusRows(
  instrumentIds: string[],
  targetFrom: string,
  targetTo: string,
): Promise<number> {
  if (instrumentIds.length === 0) return 0;
  const rows = instrumentIds.map((instrumentId) => ({
    instrumentId,
    targetFrom,
    targetTo,
    fetchStatus: 'not_requested',
    dataStatus: 'pending',
  }));
  await db.insert(instrumentDataStatus).values(rows).onConflictDoNothing({
    target: instrumentDataStatus.instrumentId,
  });
  return rows.length;
}

export async function upsertInstrumentStatus(values: {
  instrumentId: string;
  targetFrom: string;
  targetTo: string;
  fetchStatus: string;
  dataStatus: string;
  expectedDays: number;
  completeDays: number;
  partialDays: number;
  missingDays: number;
  openCriticalIssues: number;
  lastSuccessAt: Date | null;
  computedAt: Date;
}) {
  const [row] = await db
    .insert(instrumentDataStatus)
    .values({ ...values, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: instrumentDataStatus.instrumentId,
      set: {
        targetFrom: values.targetFrom,
        targetTo: values.targetTo,
        fetchStatus: values.fetchStatus,
        dataStatus: values.dataStatus,
        expectedDays: values.expectedDays,
        completeDays: values.completeDays,
        partialDays: values.partialDays,
        missingDays: values.missingDays,
        openCriticalIssues: values.openCriticalIssues,
        lastSuccessAt: values.lastSuccessAt,
        computedAt: values.computedAt,
        updatedAt: new Date(),
      },
    })
    .returning();
  return row;
}

export async function getInstrumentStatusCounters(
  instrumentId: string,
  targetFrom: string,
  targetTo: string,
) {
  const coverage = await db
    .select({
      expectedDays: sql<number>`count(*)::int`,
      completeDays: sql<number>`count(*) filter (where ${instrumentDayCoverage.storedBars} = ${instrumentDayCoverage.expectedBars})::int`,
      partialDays: sql<number>`count(*) filter (where ${instrumentDayCoverage.storedBars} > 0 and ${instrumentDayCoverage.storedBars} < ${instrumentDayCoverage.expectedBars})::int`,
      missingDays: sql<number>`count(*) filter (where ${instrumentDayCoverage.storedBars} = 0)::int`,
    })
    .from(instrumentDayCoverage)
    .where(
      and(
        eq(instrumentDayCoverage.instrumentId, instrumentId),
        gte(instrumentDayCoverage.tradingDate, targetFrom),
        lte(instrumentDayCoverage.tradingDate, targetTo),
      ),
    );
  const counters = coverage[0] ?? {
    expectedDays: 0,
    completeDays: 0,
    partialDays: 0,
    missingDays: 0,
  };
  const openCriticalIssues = await countInstrumentCriticalIssues(instrumentId);
  return { ...counters, openCriticalIssues };
}

export interface CorporateActionImportRow {
  isin?: string | null;
  symbol?: string | null;
  exDate: string;
  actionType: string;
  ratioNumerator?: string | null;
  ratioDenominator?: string | null;
  dividendPerShare?: string | null;
  priceFactor?: string | null;
  volumeFactor?: string | null;
  source?: string;
  notes?: string | null;
  status?: 'announced' | 'confirmed';
}

const ACTION_TYPES = new Set([
  'split',
  'bonus',
  'dividend',
  'merger',
  'demerger',
  'rights',
  'symbol_change',
]);

export async function importCorporateActions(input: {
  rows: CorporateActionImportRow[];
  defaultSource: string;
  dryRun?: boolean;
}) {
  if (input.rows.length > 5000) throw new Error('At most 5,000 corporate-action rows are allowed');
  const results: {
    row: number;
    ok: boolean;
    error?: string;
    instrumentId?: string;
    action?: 'inserted' | 'updated' | 'unchanged';
  }[] = [];
  const valid: (CorporateActionImportRow & { instrumentId: string })[] = [];

  for (const [index, row] of input.rows.entries()) {
    const errors: string[] = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.exDate)) errors.push('exDate must be YYYY-MM-DD');
    if (!ACTION_TYPES.has(row.actionType)) errors.push(`unsupported actionType ${row.actionType}`);
    for (const [field, value] of Object.entries({
      ratioNumerator: row.ratioNumerator,
      ratioDenominator: row.ratioDenominator,
      dividendPerShare: row.dividendPerShare,
      priceFactor: row.priceFactor,
      volumeFactor: row.volumeFactor,
    })) {
      if (value === null || value === undefined || value === '') continue;
      const numeric = Number(value);
      const positive =
        field === 'priceFactor' ||
        field === 'volumeFactor' ||
        field === 'ratioNumerator' ||
        field === 'ratioDenominator';
      if (!Number.isFinite(numeric) || (positive ? numeric <= 0 : numeric < 0)) {
        errors.push(`${field} must be a ${positive ? 'positive' : 'non-negative'} number`);
      }
    }
    if (['split', 'bonus'].includes(row.actionType) && (!row.priceFactor || !row.volumeFactor)) {
      errors.push('split and bonus rows require priceFactor and volumeFactor');
    }
    let instrumentId: string | null = null;
    if (row.isin) {
      const found = await db
        .select({ id: instruments.id })
        .from(instruments)
        .where(eq(instruments.isin, row.isin.toUpperCase()))
        .limit(1);
      instrumentId = found[0]?.id ?? null;
    }
    if (!instrumentId && row.symbol) {
      const found = await db
        .select({ id: instruments.id })
        .from(instruments)
        .where(eq(instruments.tradingSymbol, row.symbol))
        .limit(1);
      instrumentId = found[0]?.id ?? null;
    }
    if (!instrumentId) errors.push('instrument could not be resolved');
    if (errors.length > 0) {
      results.push({ row: index + 1, ok: false, error: errors.join('; ') });
    } else {
      valid.push({ ...row, instrumentId: instrumentId! });
      results.push({ row: index + 1, ok: true, instrumentId: instrumentId! });
    }
  }

  if (input.dryRun) return { dryRun: true, results, imported: 0, updated: 0 };

  let imported = 0;
  let updated = 0;
  await db.transaction(async (tx) => {
    for (const row of valid) {
      const values = {
        instrumentId: row.instrumentId,
        actionType: row.actionType,
        exDate: row.exDate,
        ratioNumerator: row.ratioNumerator ?? null,
        ratioDenominator: row.ratioDenominator ?? null,
        dividendPerShare: row.dividendPerShare ?? null,
        priceAdjustmentFactor: row.priceFactor ?? '1',
        volumeAdjustmentFactor: row.volumeFactor ?? '1',
        source: row.source ?? input.defaultSource,
        status: row.status ?? 'announced',
        notes: row.notes ?? null,
      };
      const existing = await tx
        .select()
        .from(corporateActions)
        .where(
          and(
            eq(corporateActions.instrumentId, row.instrumentId),
            eq(corporateActions.actionType, row.actionType),
            eq(corporateActions.exDate, row.exDate),
          ),
        )
        .limit(1);
      if (existing[0]) {
        await tx
          .update(corporateActions)
          .set({ ...values, updatedAt: new Date() })
          .where(eq(corporateActions.id, existing[0].id));
        updated += 1;
      } else {
        await tx.insert(corporateActions).values({ id: uuidv7(), ...values });
        imported += 1;
      }
    }
  });

  return { dryRun: false, results, imported, updated };
}

export async function repairInstrumentTickSizes(tickSizes: Record<string, string>) {
  let updated = 0;
  await db.transaction(async (tx) => {
    for (const [symbol, tickSize] of Object.entries(tickSizes)) {
      const result = await tx
        .update(instruments)
        .set({ tickSize, updatedAt: new Date() })
        .where(eq(instruments.tradingSymbol, symbol))
        .returning({ id: instruments.id });
      updated += result.length;
    }
  });
  return updated;
}

export async function getInstrumentsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select({
      instrumentId: instruments.id,
      symbol: instruments.tradingSymbol,
      name: instruments.name,
      tickSize: instruments.tickSize,
      listedOn: instruments.listedOn,
      delistedOn: instruments.delistedOn,
      isActive: instruments.isActive,
      externalKey: sql<string | null>`(
        select m.external_key from instrument_provider_mappings m
        where m.instrument_id = "instruments"."id" and m.is_primary
        order by m.valid_from desc limit 1
      )`,
    })
    .from(instruments)
    .where(inArray(instruments.id, ids));
}

/** An action is known once it is announced, confirmed or applied on its ex-date. */
export async function hasConfirmedCorporateAction(
  instrumentId: string,
  exDate: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: corporateActions.id })
    .from(corporateActions)
    .where(
      and(
        eq(corporateActions.instrumentId, instrumentId),
        eq(corporateActions.exDate, exDate),
        inArray(corporateActions.status, ['announced', 'confirmed', 'applied']),
      ),
    )
    .limit(1);
  return Boolean(rows[0]);
}
