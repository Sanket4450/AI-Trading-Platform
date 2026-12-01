import { describe, expect, it } from 'vitest';
import { toList, upstreamUrl } from './http.utils.js';

const BASE = 'http://localhost:8000/api/v1';

describe('upstreamUrl', () => {
  it('maps API segments onto the configured base', () => {
    expect(upstreamUrl(['instruments', 'abc', 'status'], '?limit=200', BASE)).toBe(
      `${BASE}/instruments/abc/status?limit=200`,
    );
  });

  it('rejects paths that could escape the API base', () => {
    expect(upstreamUrl([], '', BASE)).toBeNull();
    expect(upstreamUrl(['..'], '', BASE)).toBeNull();
    expect(upstreamUrl(['instruments', '..', 'settings'], '', BASE)).toBeNull();
    expect(upstreamUrl(['instruments', '.'], '', BASE)).toBeNull();
    expect(upstreamUrl(['instruments', ''], '', BASE)).toBeNull();
    expect(upstreamUrl(['instruments', 'a/b'], '', BASE)).toBeNull();
    expect(upstreamUrl(['instruments', 'a\\b'], '', BASE)).toBeNull();
  });
});

describe('toList', () => {
  it('normalizes repeated and comma-separated values', () => {
    expect(toList([' a ', 'b'])).toEqual(['a', 'b']);
    expect(toList('a, b,,c')).toEqual(['a', 'b', 'c']);
    expect(toList(undefined)).toBeUndefined();
  });
});
