import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { MockDataSourceAdapter } from '../../src/adapters/mockAdapter';
import { IndexedDBCache } from '../../src/core/cache';
import { JmDownloader } from '../../src/core/downloader';
import { PassthroughImageProcessor } from '../../src/core/imageProcessor';

describe('JmDownloader integration (MockDataSourceAdapter + pdf-lib)', () => {
  it('downloads ordered pages and generates a valid multi-page PDF', async () => {
    const adapter = new MockDataSourceAdapter({ delayMs: 5, pageCount: 5 });
    const downloader = new JmDownloader(
      adapter,
      new PassthroughImageProcessor(),
      new IndexedDBCache()
    );

    const progressEvents: number[] = [];
    const result = await downloader.downloadToPdf('350234', {
      concurrency: 3,
      useCache: false,
      onProgress: (p) => {
        if (p.phase === 'downloading') {
          progressEvents.push(p.completedPages);
        }
      }
    });

    expect(result.album.id).toBe('350234');
    expect(result.filename).toContain('350234.pdf');
    expect(progressEvents.length).toBe(5);

    // Verify PDF header
    const header = new TextDecoder().decode(result.pdfBytes.subarray(0, 5));
    expect(header).toBe('%PDF-');

    const loadedPdf = await PDFDocument.load(result.pdfBytes);
    expect(loadedPdf.getPageCount()).toBe(5);
  });

  it('rejects non-existent comic IDs cleanly', async () => {
    const adapter = new MockDataSourceAdapter({ delayMs: 5 });
    const downloader = new JmDownloader(
      adapter,
      new PassthroughImageProcessor(),
      new IndexedDBCache()
    );

    await expect(downloader.downloadToPdf('404', { useCache: false })).rejects.toThrow(
      /404/
    );
  });
});
