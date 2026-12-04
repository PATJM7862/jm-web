/**
 * Pure TypeScript MD5 (RFC 1321) + JM image segmentation calculation.
 * Mirrors JMComic-Crawler-Python's JmImageTool.get_num logic without external crypto deps.
 */

function rotateLeft(value: number, shift: number): number {
  return (value << shift) | (value >>> (32 - shift));
}

function addUnsigned(x: number, y: number): number {
  const lsw = (x & 0xffff) + (y & 0xffff);
  const msw = (x >> 16) + (y >> 16) + (lsw >> 16);
  return (msw << 16) | (lsw & 0xffff);
}

function md5Cycle(state: number[], k: number[]): void {
  let [a, b, c, d] = state;

  const ff = (aa: number, bb: number, cc: number, dd: number, x: number, s: number, ac: number) =>
    addUnsigned(rotateLeft(addUnsigned(addUnsigned(aa, (bb & cc) | (~bb & dd)), addUnsigned(x, ac)), s), bb);
  const gg = (aa: number, bb: number, cc: number, dd: number, x: number, s: number, ac: number) =>
    addUnsigned(rotateLeft(addUnsigned(addUnsigned(aa, (bb & dd) | (cc & ~dd)), addUnsigned(x, ac)), s), bb);
  const hh = (aa: number, bb: number, cc: number, dd: number, x: number, s: number, ac: number) =>
    addUnsigned(rotateLeft(addUnsigned(addUnsigned(aa, bb ^ cc ^ dd), addUnsigned(x, ac)), s), bb);
  const ii = (aa: number, bb: number, cc: number, dd: number, x: number, s: number, ac: number) =>
    addUnsigned(rotateLeft(addUnsigned(addUnsigned(aa, cc ^ (bb | ~dd)), addUnsigned(x, ac)), s), bb);

  a = ff(a, b, c, d, k[0], 7, 0xd76aa478);
  d = ff(d, a, b, c, k[1], 12, 0xe8c7b756);
  c = ff(c, d, a, b, k[2], 17, 0x242070db);
  b = ff(b, c, d, a, k[3], 22, 0xc1bdceee);
  a = ff(a, b, c, d, k[4], 7, 0xf57c0faf);
  d = ff(d, a, b, c, k[5], 12, 0x4787c62a);
  c = ff(c, d, a, b, k[6], 17, 0xa8304613);
  b = ff(b, c, d, a, k[7], 22, 0xfd469501);
  a = ff(a, b, c, d, k[8], 7, 0x698098d8);
  d = ff(d, a, b, c, k[9], 12, 0x8b44f7af);
  c = ff(c, d, a, b, k[10], 17, 0xffff5bb1);
  b = ff(b, c, d, a, k[11], 22, 0x895cd7be);
  a = ff(a, b, c, d, k[12], 7, 0x6b901122);
  d = ff(d, a, b, c, k[13], 12, 0xfd987193);
  c = ff(c, d, a, b, k[14], 17, 0xa679438e);
  b = ff(b, c, d, a, k[15], 22, 0x49b40821);

  a = gg(a, b, c, d, k[1], 5, 0xf61e2562);
  d = gg(d, a, b, c, k[6], 9, 0xc040b340);
  c = gg(c, d, a, b, k[11], 14, 0x265e5a51);
  b = gg(b, c, d, a, k[0], 20, 0xe9b6c7aa);
  a = gg(a, b, c, d, k[5], 5, 0xd62f105d);
  d = gg(d, a, b, c, k[10], 9, 0x02441453);
  c = gg(c, d, a, b, k[15], 14, 0xd8a1e681);
  b = gg(b, c, d, a, k[4], 20, 0xe7d3fbc8);
  a = gg(a, b, c, d, k[9], 5, 0x21e1cde6);
  d = gg(d, a, b, c, k[14], 9, 0xc33707d6);
  c = gg(c, d, a, b, k[3], 14, 0xf4d50d87);
  b = gg(b, c, d, a, k[8], 20, 0x455a14ed);
  a = gg(a, b, c, d, k[13], 5, 0xa9e3e905);
  d = gg(d, a, b, c, k[2], 9, 0xfcefa3f8);
  c = gg(c, d, a, b, k[7], 14, 0x676f02d9);
  b = gg(b, c, d, a, k[12], 20, 0x8d2a4c8a);

  a = hh(a, b, c, d, k[5], 4, 0xfffa3942);
  d = hh(d, a, b, c, k[8], 11, 0x8771f681);
  c = hh(c, d, a, b, k[11], 16, 0x6d9d6122);
  b = hh(b, c, d, a, k[14], 23, 0xfde5380c);
  a = hh(a, b, c, d, k[1], 4, 0xa4beea44);
  d = hh(d, a, b, c, k[4], 11, 0x4bdecfa9);
  c = hh(c, d, a, b, k[7], 16, 0xf6bb4b60);
  b = hh(b, c, d, a, k[10], 23, 0xbebfbc70);
  a = hh(a, b, c, d, k[13], 4, 0x289b7ec6);
  d = hh(d, a, b, c, k[0], 11, 0xeaa127fa);
  c = hh(c, d, a, b, k[3], 16, 0xd4ef3085);
  b = hh(b, c, d, a, k[6], 23, 0x04881d05);
  a = hh(a, b, c, d, k[9], 4, 0xd9d4d039);
  d = hh(d, a, b, c, k[12], 11, 0xe6db99e5);
  c = hh(c, d, a, b, k[15], 16, 0x1fa27cf8);
  b = hh(b, c, d, a, k[2], 23, 0xc4ac5665);

  a = ii(a, b, c, d, k[0], 6, 0xf4292244);
  d = ii(d, a, b, c, k[7], 10, 0x432aff97);
  c = ii(c, d, a, b, k[14], 15, 0xab9423a7);
  b = ii(b, c, d, a, k[5], 21, 0xfc93a039);
  a = ii(a, b, c, d, k[12], 6, 0x655b59c3);
  d = ii(d, a, b, c, k[3], 10, 0x8f0ccc92);
  c = ii(c, d, a, b, k[10], 15, 0xffeff47d);
  b = ii(b, c, d, a, k[1], 21, 0x85845dd1);
  a = ii(a, b, c, d, k[8], 6, 0x6fa87e4f);
  d = ii(d, a, b, c, k[15], 10, 0xfe2ce6e0);
  c = ii(c, d, a, b, k[6], 15, 0xa3014314);
  b = ii(b, c, d, a, k[13], 21, 0x4e0811a1);
  a = ii(a, b, c, d, k[4], 6, 0xf7537e82);
  d = ii(d, a, b, c, k[11], 10, 0xbd3af235);
  c = ii(c, d, a, b, k[2], 15, 0x2ad7d2bb);
  b = ii(b, c, d, a, k[9], 21, 0xeb86d391);

  state[0] = addUnsigned(state[0], a);
  state[1] = addUnsigned(state[1], b);
  state[2] = addUnsigned(state[2], c);
  state[3] = addUnsigned(state[3], d);
}

export function md5Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 8) >> 6) + 1) << 6;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLen >>> 0, true);
  view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000), true);

  const state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  const block = new Array<number>(16);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      block[i] = view.getUint32(offset + i * 4, true);
    }
    md5Cycle(state, block);
  }

  return state
    .map((word) => {
      let hex = '';
      for (let i = 0; i < 4; i++) {
        hex += ((word >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
      }
      return hex;
    })
    .join('');
}

export const DEFAULT_SCRAMBLE_ID = 220980;

/**
 * Calculates how many horizontal slices an image is split into.
 * Returns 0 when no descrambling is required.
 */
export function getSegmentationNum(
  chapterId: number,
  filenameWithoutExt: string,
  scrambleId: number = DEFAULT_SCRAMBLE_ID
): number {
  if (chapterId < scrambleId) {
    return 0;
  }
  if (chapterId < 268850) {
    return 10;
  }
  const digest = md5Hex(`${chapterId}${filenameWithoutExt}`);
  const lastCharCode = digest.charCodeAt(digest.length - 1);
  const mod = chapterId < 421926 ? lastCharCode % 10 : lastCharCode % 8;
  return mod * 2 + 2;
}

export function stripExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx === -1 ? filename : filename.slice(0, idx);
}
