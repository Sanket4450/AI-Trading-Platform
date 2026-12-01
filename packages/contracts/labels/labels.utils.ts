import {
  ACRONYM_BOUNDARY,
  ACRONYMS,
  CAMEL_BOUNDARY,
  LABEL_OVERRIDES,
  SETTING_LABELS,
  WORD_SEPARATORS,
} from './labels.constants.js';

/** Turns an enum or identifier into operator-facing words without leaking underscores. */
export function humanize(value: string): string {
  const words = value
    .replace(CAMEL_BOUNDARY, '$1 $2')
    .replace(ACRONYM_BOUNDARY, '$1 $2')
    .split(WORD_SEPARATORS)
    .filter(Boolean)
    .map((token) => {
      const lower = token.toLowerCase();
      return ACRONYMS.has(lower) ? lower.toUpperCase() : lower;
    });

  const [first, ...rest] = words;
  if (!first) return '';
  const head = ACRONYMS.has(first.toLowerCase())
    ? first
    : first.charAt(0).toUpperCase() + first.slice(1);
  return [head, ...rest].join(' ');
}

/** Maps a stored value to a display label, falling back to a readable form of the code. */
export function label(value: string | null | undefined, fallback = '—'): string {
  if (value === null || value === undefined || value === '') return fallback;
  return LABEL_OVERRIDES[value] ?? humanize(value);
}

/** Audit actions are stored as dotted codes such as `configuration.created`. */
export function formatAction(action: string): string {
  return LABEL_OVERRIDES[action] ?? humanize(action.replaceAll('.', '_'));
}

/** System setting keys are namespaced; show the operator-facing name, keep the key as evidence. */
export function formatSettingKey(key: string): string {
  const mapped = SETTING_LABELS[key];
  if (mapped) return mapped;
  const segments = key.split('.').filter(Boolean);
  return humanize(segments.at(-1) ?? key);
}
