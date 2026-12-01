import {
  API_OPERATION_HINTS,
  API_OPERATION_LABELS,
  API_OUTCOME_META,
  API_PARAM_LABELS,
  API_SERVICE_LABELS,
} from './api-calls.constants.js';
import type { ApiOutcomeMeta } from './api-calls.types.js';

const camelWords = /([a-z0-9])([A-Z])/g;
const separators = /[_-]+/g;

export function apiParamLabel(key: string): string {
  if (API_PARAM_LABELS[key]) return API_PARAM_LABELS[key];
  return key
    .replace(camelWords, '$1 $2')
    .replace(separators, ' ')
    .replace(/^./, (character) => character.toUpperCase());
}

export function apiServiceLabel(service: string): string {
  return API_SERVICE_LABELS[service] ?? service;
}

/** Falls back to the raw key so an unlabelled catalogue entry is visible, not hidden. */
export function apiOperationLabel(operation: string): string {
  return API_OPERATION_LABELS[operation] ?? operation;
}

export function apiOperationHint(operation: string): string | null {
  return API_OPERATION_HINTS[operation] ?? null;
}

export function apiOutcomeMeta(outcome: string): ApiOutcomeMeta {
  return API_OUTCOME_META[outcome] ?? API_OUTCOME_META.unknown;
}
