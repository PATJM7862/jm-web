import { AlbumMeta, DataSourceAdapter } from '../core/types';

/**
 * Generates a valid, minimal RGB PNG image of size 120x160 in pure TypeScript
 * (no DOM/Canvas required, works in both Node and Browser).
 */
export function createDeterministicTestPng(pageNumber: number): Uint8Array {
  const width = 40;
  const height = 56;
  const r = (pageNumber * 53) % 255;
  const g = (pageNumber * 97) % 255;
  const b = (pageNumber * 149) % 255;

  // Build raw RGBA scanlines (filter byte 0 + width*4 bytes per row)
  const stride = 1 + width * 4;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const zlibData = deflateUncompressed(raw);
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', zlibData);
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const totalLen =
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length;
  const png = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of [signature, ihdrChunk, idatChunk, iendChunk]) {
    png.set(part, offset);
    offset += part.length;
  }
  return png;
}

function deflateUncompressed(data: Uint8Array): Uint8Array {
  // Valid zlib stream using stored (uncompressed) DEFLATE blocks
  const maxBlock = 65535;
  const numBlocks = Math.max(1, Math.ceil(data.length / maxBlock));
  const outLen = 2 + numBlocks * 5 + data.length + 4;
  const out = new Uint8Array(outLen);
  let pos = 0;

  // zlib header (CMF=0x78, FLG=0x01)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let i = 0; i < numBlocks; i++) {
    const len = Math.min(maxBlock, data.length - offset);
    const isFinal = i === numBlocks - 1 ? 1 : 0;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    const nlen = ~len & 0xffff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(data.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }

  // Adler-32 checksum
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < data.length; i++) {
    s1 = (s1 + data[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = ((s2 << 16) | s1) >>> 0;
  out[pos++] = (adler >>> 24) & 0xff;
  out[pos++] = (adler >>> 16) & 0xff;
  out[pos++] = (adler >>> 8) & 0xff;
  out[pos++] = adler & 0xff;

  return out;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc >>> 0, false);
  return chunk;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let j = 0; j < 8; j++) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return ~crc;
}

export interface MockAdapterOptions {
  delayMs?: number;
  pageCount?: number;
  failPageIndex?: number;
}

/**
 * Authorized local test adapter for unit tests, integration tests, and UI verification.
 */
export class MockDataSourceAdapter implements DataSourceAdapter {
  readonly name = 'mock-authorized-test';

  constructor(private readonly options: MockAdapterOptions = {}) {}

  async fetchAlbumMeta(comicId: string, signal?: AbortSignal): Promise<AlbumMeta> {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (comicId === '404' || comicId === '999999') {
      throw new Error(`未找到编号为 ${comicId} 的漫画或无权访问`);
    }

    const totalPages = this.options.pageCount ?? (comicId === '100001' ? 12 : 4);
    const delayMs = this.options.delayMs ?? 30;
    await delay(delayMs, signal);

    const imageUrls = Array.from({ length: totalPages }, (_, i) => {
      const pageNum = String(i + 1).padStart(5, '0');
      return `mock://album/${comicId}/chapter/1/${pageNum}.png`;
    });

    return {
      id: comicId,
      title: `授权测试漫画 #${comicId}`,
      authors: ['测试作者'],
      tags: ['测试数据'],
      totalPages,
      chapters: [
        {
          id: '1001',
          title: '第 1 话',
          order: 1,
          scrambleId: 220980,
          imageUrls
        }
      ]
    };
  }

  async fetchImageBytes(url: string, signal?: AbortSignal): Promise<Uint8Array> {
    const delayMs = this.options.delayMs ?? 25;
    await delay(delayMs, signal);

    const match = url.match(/(\d+)\.png$/);
    const pageNum = match ? Number.parseInt(match[1], 10) : 1;

    if (this.options.failPageIndex !== undefined && pageNum === this.options.failPageIndex) {
      throw new Error(`模拟图片下载失败 (page ${pageNum})`);
    }

    return createDeterministicTestPng(pageNum);
  }
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
