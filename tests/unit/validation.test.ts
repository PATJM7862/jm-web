import { describe, expect, it } from 'vitest';
import { sanitizeFilename, validateComicId } from '../../src/core/validation';

describe('validateComicId', () => {
  it('accepts numeric IDs and strips leading zeros', () => {
    expect(validateComicId('350234')).toEqual({ valid: true, normalizedId: '350234' });
    expect(validateComicId('00350234')).toEqual({ valid: true, normalizedId: '350234' });
  });

  it('accepts JM-prefixed IDs case-insensitively', () => {
    expect(validateComicId('JM350234')).toEqual({ valid: true, normalizedId: '350234' });
    expect(validateComicId('  jm438516  ')).toEqual({ valid: true, normalizedId: '438516' });
  });

  it('rejects empty, non-numeric, or out-of-range IDs', () => {
    expect(validateComicId('').valid).toBe(false);
    expect(validateComicId('   ').valid).toBe(false);
    expect(validateComicId('abc123').valid).toBe(false);
    expect(validateComicId('0000').valid).toBe(false);
    expect(validateComicId('12345678901').valid).toBe(false);
  });
});

describe('sanitizeFilename', () => {
  it('replaces unsafe filesystem characters', () => {
    expect(sanitizeFilename('Test/Comic:Vol*1?')).toBe('Test_Comic_Vol_1_');
    expect(sanitizeFilename('   ')).toBe('comic');
  });
});
