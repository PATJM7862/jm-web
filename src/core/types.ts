export type DownloadPhase =
  | 'idle'
  | 'validating'
  | 'fetching_meta'
  | 'downloading'
  | 'building_pdf'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface ChapterMeta {
  id: string;
  title: string;
  order: number;
  scrambleId: number;
  imageUrls: string[];
}

export interface AlbumMeta {
  id: string;
  title: string;
  authors: string[];
  tags: string[];
  chapters: ChapterMeta[];
  totalPages: number;
}

export interface ImageTask {
  index: number;
  chapterId: string;
  url: string;
  filename: string;
  scrambleId: number;
}

export interface ProcessedImage {
  index: number;
  bytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png';
}

export interface DownloadProgress {
  phase: DownloadPhase;
  albumId: string;
  albumTitle?: string;
  completedPages: number;
  totalPages: number;
  bytesDownloaded: number;
  bytesPerSecond: number;
  etaSeconds: number | null;
  message: string;
}

export interface HistoryRecord {
  albumId: string;
  title: string;
  totalPages: number;
  downloadedAt: number;
  fileSizeBytes: number;
}

export interface DataSourceAdapter {
  readonly name: string;
  fetchAlbumMeta(comicId: string, signal?: AbortSignal): Promise<AlbumMeta>;
  fetchImageBytes(url: string, signal?: AbortSignal): Promise<Uint8Array>;
}

export interface ImageProcessor {
  processImage(
    rawBytes: Uint8Array,
    chapterId: string,
    filename: string,
    scrambleId: number
  ): Promise<{ bytes: Uint8Array; mimeType: 'image/jpeg' | 'image/png' }>;
}

export interface DownloadOptions {
  concurrency?: number;
  timeoutMs?: number;
  maxRetries?: number;
  useCache?: boolean;
  onProgress?: (progress: DownloadProgress) => void;
  signal?: AbortSignal;
}

export interface DownloadResult {
  album: AlbumMeta;
  pdfBytes: Uint8Array;
  filename: string;
}
