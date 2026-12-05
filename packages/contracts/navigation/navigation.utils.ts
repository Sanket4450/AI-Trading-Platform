import {
  COVERAGE_DAY_META,
  COVERAGE_DAY_PATTERN,
  DETAIL_ROUTES,
  EVALUATION_RUN_META,
  EVALUATION_RUN_PATTERN,
  EVALUATIONS_META,
  EVALUATIONS_PATTERN,
  FALLBACK_ROUTE_META,
  FROM_PARAM,
  MAX_RETURN_PATH_LENGTH,
  ORIGIN_PATHS,
  ROUTES,
  SAFE_RETURN_PATH_PATTERN,
  STRATEGY_EVALUATIONS_PATTERN,
} from './navigation.constants.js';
import type { BackLink, RouteMeta, RouteSearchParams } from './navigation.types.js';

/** Serializes a page's resolved search params back into a query string. */
export function searchParamsToQuery(searchParams: RouteSearchParams = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === FROM_PARAM || value === undefined) continue;
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (entry !== '') query.append(key, entry);
    }
  }
  return query.toString();
}

/** URL of a list page together with the filter state it is currently showing. */
export function originHref(pathname: string, searchParams: RouteSearchParams = {}): string {
  const query = searchParamsToQuery(searchParams);
  return query ? `${pathname}?${query}` : pathname;
}

/** Adds or replaces one query parameter without dropping the page's current filter state. */
export function withQueryParam(href: string, key: string, value: string): string {
  const [pathname = '', query = ''] = href.split('?');
  const params = new URLSearchParams(query);
  params.set(key, value);
  const next = params.toString();
  return next ? `${pathname}?${next}` : pathname;
}

/** Detail-page link that remembers the origin page so it can restore its filters. */
export function detailHref(pathname: string, from: string): string {
  const separator = pathname.includes('?') ? '&' : '?';
  return `${pathname}${separator}${FROM_PARAM}=${encodeURIComponent(from)}`;
}

/** Accepts only in-app list URLs; anything else is ignored in favour of the page fallback. */
export function safeReturnPath(value: string | string[] | undefined): string | null {
  if (typeof value !== 'string') return null;
  if (value.length === 0 || value.length > MAX_RETURN_PATH_LENGTH) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  if (!SAFE_RETURN_PATH_PATTERN.test(value)) return null;

  const [pathname = ''] = value.split('?');
  if (STRATEGY_EVALUATIONS_PATTERN.test(pathname)) return value;
  return ORIGIN_PATHS.has(pathname) ? value : null;
}

export function routeMetaFor(pathname: string): RouteMeta {
  const exact = ROUTES[pathname];
  if (exact) return exact;

  if (COVERAGE_DAY_PATTERN.test(pathname)) return COVERAGE_DAY_META;
  if (EVALUATION_RUN_PATTERN.test(pathname)) return EVALUATION_RUN_META;
  if (EVALUATIONS_PATTERN.test(pathname)) return EVALUATIONS_META;

  const detail = DETAIL_ROUTES.find((route) => pathname.startsWith(route.prefix));
  return detail?.meta ?? FALLBACK_ROUTE_META;
}

/**
 * Back control for a detail page. `from` wins when it is a known origin; otherwise the page's own
 * list route is used so the control is always present.
 */
export function backLinkFor(from: string | string[] | undefined, fallbackPath: string): BackLink {
  const href = safeReturnPath(from) ?? fallbackPath;
  const [pathname = ''] = href.split('?');
  return { href, label: `Back to ${routeMetaFor(pathname).title.toLowerCase()}` };
}
