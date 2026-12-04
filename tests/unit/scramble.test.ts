import { describe, expect, it } from 'vitest';
import { getSegmentationNum, md5Hex, stripExtension } from '../../src/core/scramble';

describe('md5Hex', () => {
  it('matches RFC 1321 test vectors', () => {
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Hex('message digest')).toBe('f96b697d7cb7938d525a2f31aaf161d0');
  });
});

describe('getSegmentationNum', () => {
  it('returns 0 below scrambleId', () => {
    expect(getSegmentationNum(200000, '00001', 220980)).toBe(0);
  });

  it('returns 10 between scrambleId and 268850', () => {
    expect(getSegmentationNum(250000, '00001', 220980)).toBe(10);
  });

  it('computes deterministic even segmentation counts >= 2 above 268850', () => {
    const seg1 = getSegmentationNum(350234, '00001', 220980);
    const seg2 = getSegmentationNum(500000, '00001', 220980);
    expect(seg1).toBeGreaterThanOrEqual(2);
    expect(seg1 % 2).toBe(0);
    expect(seg2).toBeGreaterThanOrEqual(2);
    expect(seg2 % 2).toBe(0);
  });

  it('strips file extensions cleanly', () => {
    expect(stripExtension('00001.webp')).toBe('00001');
    expect(stripExtension('00001')).toBe('00001');
  });
});
