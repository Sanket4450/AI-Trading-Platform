export interface BackLink {
  href: string;
  label: string;
}

/** Repeated query keys arrive as arrays, so any reader must handle both shapes. */
export type RouteSearchParams = Record<string, string | string[] | undefined>;

/** Search params of a detail page: only the drill-down origin is expected. */
export type DetailSearchParams = Promise<{ from?: string | string[] }>;

export interface RouteMeta {
  title: string;
  description: string;
}

export type InstrumentListSearchParams = Promise<{
  dataStatus?: string;
  search?: string;
  limit?: string | string[];
  offset?: string | string[];
}>;

export type JobsListSearchParams = Promise<{
  status?: string | string[];
  search?: string;
  limit?: string | string[];
  after?: string | string[];
  before?: string | string[];
}>;

export type JobDetailSearchParams = Promise<{
  from?: string | string[];
  service?: string | string[];
  outcome?: string | string[];
  limit?: string | string[];
  after?: string | string[];
  before?: string | string[];
}>;

export type CoverageDaySearchParams = Promise<{
  from?: string | string[];
  issuesOffset?: string | string[];
}>;
