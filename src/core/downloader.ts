import { IndexedDBCache } from './cache';
import { buildPdfFromImages, PdfBuildMetadata } from './pdfBuilder';
import { DEFAULT_SCRAMBLE_ID } from './scramble';
import { runTaskQueue, TaskCancelledError } from './taskQueue';
import {
  AlbumMeta,
  DataSourceAdapter,
  DownloadOptions,
  DownloadProgress,
  DownloadResult,
  ImageProcessor,
  ImageTask,
  ProcessedImage
} from './types';
import { sanitizeFilename, validateComicId } from './validation';
import type { PdfWorkerMessage } from './workers/pdf.worker';

export class JmDownloader {
  constructor(
    private readonly adapter: DataSourceAdapter,
    private readonly imageProcessor: ImageProcessor,
    private readonly cache: IndexedDBCache = new IndexedDBCache()
  ) {}

  async downloadToPdf(rawComicId: string, options: DownloadOptions = {}): Promise<DownloadResult> {
    const {
      concurrency = 4,
      timeoutMs = 15000,
      maxRetries = 2,
      useCache = true,
      onProgress,
      signal
    } = options;

    const emit = (progress: DownloadProgress) => {
      onProgress?.(progress);
    };

    const validation = validateComicId(rawComicId);
    if (!validation.valid || !validation.normalizedId) {
      throw new Error(validation.error || '漫画 ID 无效');
    }
    const albumId = validation.normalizedId;

    emit({
      phase: 'fetching_meta',
      albumId,
      completedPages: 0,
      totalPages: 0,
      bytesDownloaded: 0,
      bytesPerSecond: 0,
      etaSeconds: null,
      message: '正在获取漫画信息...'
    });

    const album = await this.adapter.fetchAlbumMeta(albumId, signal);
    const tasks = this.flattenTasks(album);

    if (tasks.length === 0) {
      throw new Error('该漫画暂无可下载的图片页面');
    }

    const startTime = Date.now();
    let completedPages = 0;
    let bytesDownloaded = 0;

    const processedImages = await runTaskQueue<ImageTask, ProcessedImage>(tasks, {
      concurrency,
      timeoutMs,
      maxRetries,
      signal,
      worker: async (task, attemptSignal) => {
        const cacheKey = `${album.id}:${task.chapterId}:${task.filename}`;
        if (useCache) {
          const cached = await this.cache.getImage(cacheKey);
          if (cached) {
            return {
              index: task.index,
              bytes: cached.bytes,
              mimeType: cached.mimeType
            };
          }
        }

        const rawBytes = await this.adapter.fetchImageBytes(task.url, attemptSignal);
        bytesDownloaded += rawBytes.byteLength;

        const processed = await this.imageProcessor.processImage(
          rawBytes,
          task.chapterId,
          task.filename,
          task.scrambleId
        );

        if (useCache) {
          await this.cache.putImage(cacheKey, processed.bytes, processed.mimeType);
        }

        return {
          index: task.index,
          bytes: processed.bytes,
          mimeType: processed.mimeType
        };
      },
      onItemComplete: (_idx, _res, total) => {
        completedPages += 1;
        const elapsedSec = Math.max(0.1, (Date.now() - startTime) / 1000);
        const bytesPerSecond = Math.round(bytesDownloaded / elapsedSec);
        const pagesPerSec = completedPages / elapsedSec;
        const remainingPages = total - completedPages;
        const etaSeconds =
          pagesPerSec > 0 ? Math.ceil(remainingPages / pagesPerSec) : null;

        emit({
          phase: 'downloading',
          albumId: album.id,
          albumTitle: album.title,
          completedPages,
          totalPages: total,
          bytesDownloaded,
          bytesPerSecond,
          etaSeconds,
          message: `正在下载并处理图片 (${completedPages}/${total})`
        });
      }
    });

    if (signal?.aborted) {
      throw new TaskCancelledError();
    }

    emit({
      phase: 'building_pdf',
      albumId: album.id,
      albumTitle: album.title,
      completedPages: tasks.length,
      totalPages: tasks.length,
      bytesDownloaded,
      bytesPerSecond: 0,
      etaSeconds: null,
      message: '正在合成 PDF 文件...'
    });

    const metadata: PdfBuildMetadata = {
      title: album.title,
      author: album.authors.join(', '),
      subject: `JM${album.id}`
    };

    const pdfBytes = await this.buildPdf(processedImages, metadata, signal);

    // Release references to intermediate image buffers promptly
    processedImages.length = 0;

    await this.cache.addHistory({
      albumId: album.id,
      title: album.title,
      totalPages: tasks.length,
      downloadedAt: Date.now(),
      fileSizeBytes: pdfBytes.byteLength
    });

    const filename = `${sanitizeFilename(album.title)}_${album.id}.pdf`;

    emit({
      phase: 'completed',
      albumId: album.id,
      albumTitle: album.title,
      completedPages: tasks.length,
      totalPages: tasks.length,
      bytesDownloaded,
      bytesPerSecond: 0,
      etaSeconds: 0,
      message: 'PDF 生成完成'
    });

    return { album, pdfBytes, filename };
  }

  private flattenTasks(album: AlbumMeta): ImageTask[] {
    const tasks: ImageTask[] = [];
    const sortedChapters = [...album.chapters].sort((a, b) => a.order - b.order);
    let globalIndex = 0;

    for (const chapter of sortedChapters) {
      for (const url of chapter.imageUrls) {
        const filename = extractImageFilename(url, globalIndex);
        tasks.push({
          index: globalIndex++,
          chapterId: chapter.id,
          url,
          filename,
          scrambleId: chapter.scrambleId || DEFAULT_SCRAMBLE_ID
        });
      }
    }
    return tasks;
  }

  private async buildPdf(
    images: ProcessedImage[],
    metadata: PdfBuildMetadata,
    signal?: AbortSignal
  ): Promise<Uint8Array> {
    if (typeof Worker === 'undefined') {
      return buildPdfFromImages(images, metadata);
    }

    const { default: PdfWorker } = await import('./workers/pdf.worker?worker');

    return new Promise<Uint8Array>((resolve, reject) => {
      const worker = new PdfWorker();

      const cleanup = () => {
        signal?.removeEventListener('abort', onAbort);
        worker.terminate();
      };

      const onAbort = () => {
        cleanup();
        reject(new TaskCancelledError());
      };

      if (signal?.aborted) {
        onAbort();
        return;
      }

      signal?.addEventListener('abort', onAbort, { once: true });

      worker.onmessage = (event: MessageEvent<PdfWorkerMessage>) => {
        const data = event.data;
        if (data.type === 'done') {
          cleanup();
          resolve(data.pdfBytes);
        } else if (data.type === 'error') {
          cleanup();
          reject(new Error(data.message));
        }
      };

      worker.onerror = (err) => {
        cleanup();
        reject(new Error(err.message || 'Web Worker PDF 生成异常'));
      };

      worker.postMessage({ images, metadata });
    });
  }
}

export function triggerBrowserDownload(pdfBytes: Uint8Array, filename: string): void {
  const bufferCopy = new Uint8Array(pdfBytes.byteLength);
  bufferCopy.set(pdfBytes);
  const blob = new Blob([bufferCopy], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function extractImageFilename(rawUrl: string, index: number): string {
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    const inner = parsed.searchParams.get('url');
    const target = inner ? inner.split('?')[0] : parsed.pathname;
    const name = target.split('/').pop();
    if (name) return name;
  } catch {
    // Fallback below
  }
  const cleanUrl = rawUrl.split('?')[0];
  return cleanUrl.split('/').pop() || `${index + 1}.jpg`;
}
