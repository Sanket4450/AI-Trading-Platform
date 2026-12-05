import { describe, expect, it } from 'vitest';
import { signedValueTone } from './ui.utils.js';

describe('signedValueTone', () => {
  it('marks positive figures green and negative figures red', () => {
    expect(signedValueTone(12.5)).toBe('success');
    expect(signedValueTone(-0.01)).toBe('danger');
  });

  it('keeps zero, missing and non-numeric figures neutral', () => {
    expect(signedValueTone(0)).toBe('default');
    expect(signedValueTone(null)).toBe('default');
    expect(signedValueTone(undefined)).toBe('default');
    expect(signedValueTone('')).toBe('default');
    expect(signedValueTone('n/a')).toBe('default');
  });

  it('accepts numeric strings from stored metrics', () => {
    expect(signedValueTone('42')).toBe('success');
    expect(signedValueTone('-42')).toBe('danger');
    expect(signedValueTone('0')).toBe('default');
  });
});
